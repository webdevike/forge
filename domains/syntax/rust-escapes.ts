import type { Node } from "web-tree-sitter";
import { ancestors, descendants, type Escape, escapesOf, fieldText } from "./model.ts";

const UNSEEN_CONFIGURATION =
  /\b(false|debug_assertions|overflow_checks|any\s*\(\s*\)|not\s*\(\s*(test|true|all\s*\(\s*\))\s*\))/;
const PANICKING_METHOD = /^(split_at|split_at_mut|swap_remove|copy_from_slice)$/;
const GENERATED_ITEM =
  /\bpub\s+(async\s+|const\s+|unsafe\s+)*(fn|struct|enum|const|static|trait|type|mod)\b/;

export function rustEscapes(root: Node): Escape[] {
  return [
    ...escapesOf("unchecked index", [
      ...descendants(root, "index_expression").filter(
        (expression) => isProductCode(expression) && !/\[\s*\.\.\s*\]$/.test(expression.text),
      ),
      ...descendants(root, "call_expression").filter(
        (call) => PANICKING_METHOD.test(methodOf(call)) && isProductCode(call),
      ),
    ]),
    ...escapesOf("unseen build", [
      ...descendants(root, "attribute_item", "inner_attribute_item").filter(
        (attribute) => /^#!?\[\s*cfg\b/.test(attribute.text) && isUnseen(attribute),
      ),
      ...descendants(root, "macro_invocation").filter(
        (call) => fieldText(call, "macro") === "cfg" && isUnseen(call),
      ),
    ]),
    ...escapesOf(
      "hidden dead code",
      descendants(root, "const_item", "static_item", "function_item", "struct_item").filter(
        (item) => /^_./.test(fieldText(item, "name") ?? ""),
      ),
    ),
    ...escapesOf("silent test", descendants(root, "function_item").filter(assertsNothing)),
    ...escapesOf(
      "conditional test",
      descendants(root, "macro_invocation").filter(isGatedAssertion),
    ),
    ...escapesOf(
      "generated item",
      descendants(root, "macro_definition").filter((macro) => GENERATED_ITEM.test(macro.text)),
    ),
  ];
}

function assertsNothing(item: Node): boolean {
  const attributes = item.previousNamedSibling?.text ?? "";
  return (
    /^#\[(\w+::)?test\]$/.test(attributes) && !/assert|panic!|unwrap|expect|\?/.test(item.text)
  );
}

function isGatedAssertion(call: Node): boolean {
  const around = ancestors(call);
  return (
    /^assert/.test(fieldText(call, "macro") ?? "") &&
    !isProductCode(call) &&
    around.some(({ type }) => type === "if_expression")
  );
}

function isUnseen(node: Node): boolean {
  return UNSEEN_CONFIGURATION.test(node.text);
}

function methodOf(call: Node): string {
  const callee = call.childForFieldName("function");
  return callee?.type === "field_expression" ? (fieldText(callee, "field") ?? "") : "";
}

export function isProductCode(node: Node): boolean {
  return !ancestors(node).some((ancestor) =>
    /^#\[(cfg\(test\)|(\w+::)?test)\]$/.test(ancestor.previousNamedSibling?.text ?? ""),
  );
}
