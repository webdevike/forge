import type { Node } from "web-tree-sitter";
import {
  ancestors,
  descendants,
  type Escape,
  escapesOf,
  fieldText,
  namedChildren,
} from "./model.ts";

const UNTYPED_PARSERS = /^(JSON\.parse|Bun\.YAML\.parse)$|\.json$/;
const TEST_CALL = /^(test|it|describe)(?<modifiers>(\.\w+)*)$/;
const EFFECT_TEST_CALL =
  /^([a-z]\w*\.)?(effect|live|scoped|scopedLive|layer)(?<off>\.(skip|skipIf|runIf|only|fails))?$/;
const HONEST_MODIFIERS = new Set([
  ...["each", "concurrent", "serial"],
  ...["effect", "live", "scoped", "scopedLive", "layer", "prop"],
]);
const OFF_OPTIONS = /^["']?(skip|only|todo|fails)["']?$/;
const BRANCHES = new Set([
  "if_statement",
  "ternary_expression",
  "switch_statement",
  "binary_expression",
  "try_statement",
]);
const PASS_THROUGH = new Set(["await_expression", "parenthesized_expression", "pair", "object"]);
const VALIDATORS =
  /(^|\.)(safeParse|parse|safeParseAsync|parseAsync|safeDecode|decode)$|^(String|Number|Boolean|Array\.isArray)$/;

export function typescriptEscapes(root: Node): Escape[] {
  const calls = descendants(root, "call_expression");
  return [
    ...escapesOf("unchecked json", calls.filter(isUncheckedJson)),
    ...escapesOf("conditional test", calls.filter(isConditionalTest)),
    ...escapesOf("repeated example", calls.filter(repeatsAnExample)),
    ...escapesOf("type claim", [
      ...descendants(root, "type_predicate_annotation", "asserts_annotation"),
      ...calls.filter((call) => /\.custom<[\s\S]*>\(\s*\)$/.test(call.text)),
    ]),
    ...escapesOf(
      "hidden load",
      descendants(root, "import_statement").filter((statement) =>
        /\bcreateRequire\b/.test(statement.text),
      ),
    ),
  ];
}

function calleeOf(call: Node): string {
  return fieldText(call, "function") ?? "";
}

function isUncheckedJson(call: Node): boolean {
  if (!UNTYPED_PARSERS.test(calleeOf(call)) || calleeOf(call) === "Response.json") {
    return false;
  }
  const receiver = ancestors(call).find((ancestor) => !PASS_THROUGH.has(ancestor.type));
  switch (receiver?.type) {
    case "arguments":
      return !isValidated(receiver);
    case "variable_declarator":
      return !/^:\s*unknown$/.test(fieldText(receiver, "type") ?? "");
    case "return_statement":
    case "arrow_function":
      return !returnsUnknown(call);
    default:
      return true;
  }
}

function isValidated(argument: Node): boolean {
  const callee = argument.parent === null ? "" : calleeOf(argument.parent);
  return VALIDATORS.test(callee) && callee !== "JSON.parse";
}

function returnsUnknown(call: Node): boolean {
  const owner = ancestors(call).find((ancestor) => ancestor.childForFieldName("body") !== null);
  return owner !== undefined && /\bunknown\b/.test(fieldText(owner, "return_type") ?? "");
}

function isConditionalTest(call: Node): boolean {
  if (hasOffOption(call)) {
    return true;
  }
  const callee = calleeOf(call);
  const match = TEST_CALL.exec(callee) ?? EFFECT_TEST_CALL.exec(callee);
  if (match === null) {
    return false;
  }
  const modifiers = (match.groups?.modifiers ?? "").split(".").slice(1);
  const isSwitchedOff =
    match.groups?.off !== undefined || modifiers.some((name) => !HONEST_MODIFIERS.has(name));
  return isSwitchedOff || ancestors(call).some((ancestor) => BRANCHES.has(ancestor.type));
}

function hasOffOption(call: Node): boolean {
  const callee = call.childForFieldName("function");
  const name = callee?.type === "call_expression" ? calleeOf(callee) : calleeOf(call);
  const given = call.childForFieldName("arguments");
  if (given === null || !(TEST_CALL.test(name) || EFFECT_TEST_CALL.test(name))) {
    return false;
  }
  return namedChildren(given)
    .slice(name.endsWith(".prop") ? 2 : 1)
    .filter(({ type }) => type === "object")
    .flatMap(namedChildren)
    .some((option) => OFF_OPTIONS.test(fieldText(option, "key") ?? option.text));
}

function repeatsAnExample(call: Node): boolean {
  if (!/^(test|it|describe)(\.\w+)*\.each$/.test(calleeOf(call))) {
    return false;
  }
  const table = call.childForFieldName("arguments")?.namedChild(0);
  const rows = table?.type === "array" ? namedChildren(table).map((row) => row.text) : [];
  return new Set(rows).size < rows.length;
}
