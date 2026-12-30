import type { Node } from "web-tree-sitter";
import { ancestors, descendants, fieldText, type LanguageReader, namedChildren } from "./model.ts";
import { findUnbuiltLines, plantRustBugs } from "./plantable.ts";
import { rustEscapes } from "./rust-escapes.ts";

const SUPPRESSING_ATTRIBUTE =
  /^#!?\[\s*(allow|expect|warn|path|ignore|automatically_derived|coverage|cfg_attr|[\w:]*::skip)\b/;
const SUPPRESSING_MACRO = /^((std|core)::)?include$/;
const SUPPRESSING_TOKENS =
  /#\s*!?\s*\[\s*(allow|expect|warn|path|ignore|automatically_derived|cfg_attr)\b/;
const DOC_TOKENS = /#\s*!?\s*\[\s*doc\b/;
const LOGIC_TYPES = [
  "if_expression",
  "for_expression",
  "while_expression",
  "loop_expression",
  "binary_expression",
];

export const rustReader: LanguageReader = {
  behaviorTypes: ["function_item", "closure_expression"],
  stringTypes: ["string_content"],
  narrations: (root) => [
    ...attributes(root).filter((attribute) => /^#!?\[\s*doc\b/.test(attribute.text)),
    ...macros(root).filter((macro) => DOC_TOKENS.test(macro.text)),
    ...descendants(root, "expression_statement").filter((statement) =>
      isText(namedChildren(statement)[0] ?? null),
    ),
    ...descendants(root, "const_item").filter(
      (item) => fieldText(item, "name") === "_" && isText(item.childForFieldName("value")),
    ),
  ],
  suppressions: (root) => [
    ...attributes(root).filter((attribute) => SUPPRESSING_ATTRIBUTE.test(attribute.text)),
    ...descendants(root, "macro_invocation").filter((call) =>
      SUPPRESSING_MACRO.test(fieldText(call, "macro") ?? ""),
    ),
    ...macros(root).filter((macro) => SUPPRESSING_TOKENS.test(macro.text)),
  ],
  escapes: rustEscapes,
  imports: () => [],
  exports: (root) => namedChildren(root).flatMap(publicNames),
  openExports: (root) => namedChildren(root).flatMap(openExport),
  logic: (root) => [
    ...descendants(root, ...LOGIC_TYPES),
    ...descendants(root, "function_item").filter((item) => fieldText(item, "name") !== "main"),
    ...descendants(root, "match_pattern").filter(
      (pattern) => descendants(pattern, "range_pattern", "integer_literal").length > 0,
    ),
  ],
  definitions: () => [],
  plantableBugs: plantRustBugs,
  unbuiltLines: findUnbuiltLines,
  childModules: (root) =>
    descendants(root, "mod_item")
      .filter((item) => item.childForFieldName("body") === null)
      .map((item) =>
        [item, ...ancestors(item)]
          .filter(({ type }) => type === "mod_item")
          .map((module) => (fieldText(module, "name") ?? "").replace(/^r#/, ""))
          .reverse()
          .join("/"),
      ),
};

function attributes(root: Node): Node[] {
  return descendants(root, "attribute_item", "inner_attribute_item");
}

function macros(root: Node): Node[] {
  return descendants(root, "macro_invocation", "macro_definition");
}

function isText(node: Node | null): boolean {
  return node?.type === "string_literal" || node?.type === "raw_string_literal";
}

function isPublic(item: Node): boolean {
  return namedChildren(item).some((child) => {
    return child.type === "visibility_modifier" && child.text === "pub";
  });
}

function publicNames(item: Node): string[] {
  if (item.type === "macro_definition") {
    const isExported = /macro_export/.test(item.previousNamedSibling?.text ?? "");
    return isExported ? [fieldText(item, "name") ?? ""] : [];
  }
  if (!isPublic(item) || item.type === "mod_item") {
    return [];
  }
  if (item.type !== "use_declaration") {
    return [fieldText(item, "name") ?? item.type];
  }
  const argument = item.childForFieldName("argument");
  return argument === null ? [] : usedNames(argument);
}

function openExport(item: Node): string[] {
  if (!isPublic(item)) {
    return [];
  }
  const isWholeUse =
    item.childForFieldName("argument")?.type === "identifier" ||
    descendants(item, "use_wildcard").length > 0;
  const isWhole = item.type === "mod_item" || (item.type === "use_declaration" && isWholeUse);
  return isWhole ? [fieldText(item, "name") ?? fieldText(item, "argument") ?? item.text] : [];
}

function usedNames(tree: Node): string[] {
  switch (tree.type) {
    case "use_list":
      return namedChildren(tree).flatMap(usedNames);
    case "scoped_use_list": {
      const list = tree.childForFieldName("list");
      return list === null ? [] : usedNames(list);
    }
    case "use_as_clause":
      return [fieldText(tree, "alias") ?? tree.text];
    case "scoped_identifier":
      return [fieldText(tree, "name") ?? tree.text];
    case "use_wildcard":
      return [];
    default:
      return [tree.text];
  }
}
