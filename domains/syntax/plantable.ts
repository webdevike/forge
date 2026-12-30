import type { Node } from "web-tree-sitter";
import {
  ancestors,
  descendants,
  fieldText,
  lineOf,
  namedChildren,
  type PlantableBug,
} from "./model.ts";
import { isProductCode } from "./rust-escapes.ts";

const SWAPPED_OPERATORS: Readonly<Record<string, string>> = {
  "+": "-",
  "-": "+",
  "*": "//",
  "/": "*",
  "//": "*",
  "%": "//",
  "**": "*",
};
const ALREADY_DEFAULT = /^(0(\.0)?|""|false|None|Default::default\(\)|\w+::new\(\))$/;

const PANIC = 'panic!("planted")';
const LAZY_FALLBACKS: Readonly<Record<string, string>> = {
  ok_or: `ok_or_else(|| ${PANIC})`,
  or: `or_else(|_| ${PANIC})`,
};
const LOOSER_TYPES: Readonly<Record<string, string>> = {
  PositiveInt: "int",
  NonNegativeInt: "int",
  NegativeInt: "int",
  PositiveFloat: "float",
  NonNegativeFloat: "float",
  StrictInt: "int",
  StrictStr: "str",
};
const FIELD_LIMITS = /^(gt|ge|lt|le|min_length|max_length|pattern|multiple_of|strict)$/;

export function plantRustBugs(root: Node): PlantableBug[] {
  const find = (...types: string[]): Node[] =>
    descendants(root, ...types).filter((node) => isProductCode(node));
  const conditions = find("if_expression")
    .flatMap((branch) => branch.childForFieldName("condition") ?? [])
    .filter((condition) => !/^let_c/.test(condition.type));
  const errors = find("call_expression").filter((call) => fieldText(call, "function") === "Err");
  const texts = find("string_literal").filter(isRustValue);
  const numbers = find("integer_literal").filter(
    (number) => isRustValue(number) && /^\d+$/.test(number.text),
  );
  return [
    ...conditions.flatMap((node) => [replace(node, "true"), replace(node, "false")]),
    ...find("call_expression").flatMap(dropFilter),
    ...find("field_initializer").flatMap((field) => plantInField(root, field)),
    ...errors.map((call) => replace(call, PANIC)),
    ...find("call_expression").flatMap(panicOnFallback),
    ...find("function_item")
      .flatMap((item) => item.childForFieldName("body") ?? [])
      .map((body) => replace(body, `{ ${PANIC} }`)),
    ...texts.filter(({ text }) => text !== '""').map((text) => replace(text, '""')),
    ...numbers.map((number) => replace(number, String(Number(number.text) + 1))),
  ];
}

function panicOnFallback(call: Node): PlantableBug[] {
  const method = call.childForFieldName("function")?.childForFieldName("field");
  const lazy = LAZY_FALLBACKS[method?.text ?? ""];
  return method && lazy !== undefined
    ? [{ ...replace(call, lazy), line: lineOf(method), start: method.startIndex }]
    : [];
}

function isRustValue(node: Node): boolean {
  const { parent } = node;
  return parent?.type === "match_arm" || parent?.type === "block" || parent?.type === "arguments";
}

export function plantPythonBugs(root: Node): PlantableBug[] {
  const bodies = descendants(root, "decorated_definition")
    .flatMap((decorated) => decorated.childForFieldName("definition") ?? [])
    .filter(({ type }) => type === "function_definition")
    .flatMap((definition) => definition.childForFieldName("body") ?? []);
  const looseLambdas = descendants(root, "lambda")
    .filter((lambda) => !ancestors(lambda).some(({ type }) => type === "function_definition"))
    .flatMap((lambda) => lambda.childForFieldName("body") ?? []);
  return [
    ...bodies.flatMap(plantInBody),
    ...looseLambdas.flatMap((body) => [...plantInBody(body), replace(body, "None")]).map(always),
    ...descendants(root, "except_clause").flatMap(rethrow).map(always),
    ...descendants(root, "keyword_argument").flatMap(misreadText).map(always),
    ...descendants(root, "class_definition").flatMap(loosenFields).map(always),
  ];
}

function plantInBody(body: Node): PlantableBug[] {
  return [
    ...descendants(body, "binary_operator").flatMap(swapOperator),
    ...descendants(body, "comparison_operator", "boolean_operator").map((node) =>
      replace(node, `not (${node.text})`),
    ),
    ...descendants(body, "return_statement")
      .flatMap((statement) => statement.namedChild(0) ?? [])
      .filter(({ type }) => type !== "none")
      .map((value) => replace(value, "None")),
  ];
}

function rethrow(handler: Node): PlantableBug[] {
  const body = namedChildren(handler).find(({ type }) => type === "block");
  return body === undefined || body.text.trim() === "raise" ? [] : [replace(body, "raise")];
}

function misreadText(argument: Node): PlantableBug[] {
  const value = argument.childForFieldName("value");
  const isEncoding = fieldText(argument, "name") === "encoding" && value?.type === "string";
  return isEncoding ? [replace(value, '"utf-16"')] : [];
}

function loosenFields(definition: Node): PlantableBug[] {
  if (!/\bBaseModel\b/.test(fieldText(definition, "superclasses") ?? "")) {
    return [];
  }
  const types = descendants(definition, "type").flatMap((type) => {
    const looser = LOOSER_TYPES[type.text];
    return looser === undefined ? [] : [replace(type, looser)];
  });
  const limits = descendants(definition, "keyword_argument").filter((argument) =>
    FIELD_LIMITS.test(fieldText(argument, "name") ?? ""),
  );
  return [...types, ...limits.map((limit) => replace(limit, "**{}"))];
}

function always(bug: PlantableBug): PlantableBug {
  return { ...bug, isAlwaysPlanted: true };
}

function plantInField(root: Node, field: Node): PlantableBug[] {
  const value = field.childForFieldName("value");
  const name = fieldText(field, "field");
  if (value === null || name === undefined) {
    return [];
  }
  const variant = otherVariant(root, value);
  if (variant !== undefined) {
    return [replace(value, variant)];
  }
  return [
    ...(ALREADY_DEFAULT.test(value.text) ? [] : [replace(value, "Default::default()")]),
    ...(value.text === name ? [] : [replace(value, name)]),
  ];
}

function otherVariant(root: Node, value: Node): string | undefined {
  const [owner, chosen, ...rest] = value.text.split("::");
  const declaration = descendants(root, "enum_item").find((it) => fieldText(it, "name") === owner);
  if (value.type !== "scoped_identifier" || declaration === undefined || rest.length > 0) {
    return undefined;
  }
  const variants = descendants(declaration, "enum_variant").filter(
    (variant) => variant.childForFieldName("body") === null,
  );
  const other = variants.find((variant) => fieldText(variant, "name") !== chosen);
  return other === undefined ? undefined : `${owner}::${fieldText(other, "name")}`;
}

function dropFilter(call: Node): PlantableBug[] {
  const callee = call.childForFieldName("function");
  const method = callee?.childForFieldName("field");
  const receiver = callee?.childForFieldName("value");
  return receiver && method?.text === "filter"
    ? [{ ...replace(call, ""), line: lineOf(method), start: receiver.endIndex }]
    : [];
}

function swapOperator(expression: Node): PlantableBug[] {
  const operator = expression.childForFieldName("operator");
  const swapped = SWAPPED_OPERATORS[operator?.text ?? ""];
  return operator === null || swapped === undefined ? [] : [replace(operator, swapped)];
}

function replace(node: Node, replacement: string): PlantableBug {
  const owner = ancestors(node).find(({ type }) => /^function_(item|definition)$/.test(type));
  return {
    line: lineOf(node),
    lastLine: node.endPosition.row + 1,
    start: node.startIndex,
    end: node.endIndex,
    replacement,
    isAlwaysPlanted: false,
    functionLines: [lineOf(owner ?? node), (owner ?? node).endPosition.row + 1],
  };
}

export function findUnbuiltLines(root: Node): [number, number][] {
  return descendants(root, "attribute_item")
    .filter((attribute) => /^#\[\s*cfg\s*\(\s*not\s*\(\s*feature\b/.test(attribute.text))
    .map((attribute) => {
      let item = attribute.nextNamedSibling;
      while (item?.type === "attribute_item") {
        item = item.nextNamedSibling;
      }
      return [lineOf(attribute), (item ?? attribute).endPosition.row + 1];
    });
}
