import type { Node } from "web-tree-sitter";
import { ancestors, descendants, type Escape, escapesOf, fieldText } from "./model.ts";

const UNTYPED_PARSERS = /^(json|tomllib|pickle|marshal)\.loads?$|^yaml\.\w*load\w*$|\.json$/;
const HIDDEN_LOADERS = /^(importlib(\.(util|machinery|abc))?|imp|runpy|pkgutil)$/;
const HARMLESS_IMPORTLIB = new Set(["resources", "metadata"]);
const VALIDATORS =
  /(^|\.)(model_validate|model_validate_json|validate_python|validate_json)$|^(isinstance|int|str|float|bool)$/;
const RUNS_TEXT = /^(__import__|exec|eval|compile)$/;
const CLAIMED_TYPES = /\b(TypeGuard|TypeIs)\b/;
const TYPE_FORMS = /(^|\.)(Literal|Annotated)$/;

export function pythonEscapes(root: Node): Escape[] {
  const calls = descendants(root, "call");
  const imports = descendants(root, "import_statement", "import_from_statement");
  return [
    ...escapesOf("unchecked json", calls.filter(isUncheckedJson)),
    ...escapesOf("unchecked index", descendants(root, "subscript").filter(isUncheckedIndex)),
    ...escapesOf("conditional test", [
      ...descendants(root, "function_definition", "class_definition").filter(isConditionalTest),
      ...descendants(root, "assert_statement").filter(isConditionalAssertion),
    ]),
    ...escapesOf(
      "type claim",
      imports.filter((statement) => CLAIMED_TYPES.test(statement.text)),
    ),
    ...escapesOf("hidden load", [
      ...imports.filter(loadsAtRunTime),
      ...calls.filter((call) => RUNS_TEXT.test(fieldText(call, "function") ?? "")),
    ]),
  ];
}

function isUncheckedJson(call: Node): boolean {
  if (!UNTYPED_PARSERS.test(fieldText(call, "function") ?? "")) {
    return false;
  }
  const receiver = ancestors(call).find(
    ({ type }) => type !== "await" && type !== "parenthesized_expression",
  );
  switch (receiver?.type) {
    case "match_statement":
      return false;
    case "argument_list":
      return !VALIDATORS.test(fieldText(receiver.parent ?? receiver, "function") ?? "");
    case "assignment":
      return fieldText(receiver, "type") !== honestTypeOf(call);
    case "return_statement":
      return !returnsObject(call);
    default:
      return true;
  }
}

function returnsObject(call: Node): boolean {
  const owner = ancestors(call).find(({ type }) => type === "function_definition");
  return owner !== undefined && fieldText(owner, "return_type") === "object";
}

function honestTypeOf(call: Node): string {
  const isToml = (fieldText(call, "function") ?? "").startsWith("tomllib.");
  return isToml ? "dict[str, object]" : "object";
}

function isUncheckedIndex(subscript: Node): boolean {
  const index = subscript.childForFieldName("subscript");
  const value = fieldText(subscript, "value") ?? "";
  const isKey = index?.type === "identifier" || index?.type === "attribute";
  const isFixed = /^-?\d+$/.test(index?.text ?? "");
  return (
    (isFixed || (isKey && /^[a-z_]/.test(value))) &&
    !TYPE_FORMS.test(value) &&
    !isWritten(subscript) &&
    !isTypeOrSortKey(subscript)
  );
}

function isWritten(subscript: Node): boolean {
  const { parent } = subscript;
  return (
    parent?.type === "delete_statement" || parent?.childForFieldName("left")?.id === subscript.id
  );
}

function isTypeOrSortKey(subscript: Node): boolean {
  const around = ancestors(subscript);
  return around.some(
    (ancestor, position) =>
      ancestor.type === "type" ||
      ancestor.type === "type_alias_statement" ||
      (ancestor.type === "lambda" && fieldText(around[position + 1] ?? ancestor, "name") === "key"),
  );
}

function isConditionalTest(definition: Node): boolean {
  const name = fieldText(definition, "name") ?? "";
  return /^(test_|Test)/.test(name) && isInsideIf(definition);
}

function isConditionalAssertion(assertion: Node): boolean {
  const around = ancestors(assertion);
  const test = around.findIndex(({ type }) => type === "function_definition");
  return around.slice(0, Math.max(test, 0)).some(({ type }) => type === "if_statement");
}

function isInsideIf(node: Node): boolean {
  return ancestors(node).some(({ type }) => type === "if_statement");
}

function loadsAtRunTime(statement: Node): boolean {
  const source = fieldText(statement, "module_name") ?? fieldText(statement, "name") ?? "";
  const [first = ""] = source.split(" ");
  const names = statement.childrenForFieldName("name").map((name) => name?.text ?? "");
  const isHarmless =
    statement.type === "import_from_statement" &&
    first === "importlib" &&
    names.every((name) => HARMLESS_IMPORTLIB.has(name.split(" ")[0] ?? ""));
  return HIDDEN_LOADERS.test(first) && !isHarmless;
}
