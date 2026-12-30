import type { Node } from "web-tree-sitter";
import {
  descendants,
  fieldText,
  type ImportReference,
  type LanguageReader,
  lineOf,
  namedChildren,
} from "./model.ts";
import { typescriptEscapes } from "./typescript-escapes.ts";

const DIRECTIVE_PROLOGUES = new Set(["use strict", "use client", "use server"]);
const LOADERS = new Set(["import", "require", "require.resolve", "import.meta.require"]);
const LOGIC_OPERATORS = /^([-+*/%&|^<>]|[=!]==?|\*\*|<=|>=|&&|\|\||<<|>>>?)$/;
const LOGIC_TYPES = [
  "function_declaration",
  "function_expression",
  "arrow_function",
  "class_declaration",
  "if_statement",
  "switch_statement",
  "for_statement",
  "for_in_statement",
  "while_statement",
  "do_statement",
  "ternary_expression",
];

export const typescriptReader: LanguageReader = {
  behaviorTypes: [
    "function_declaration",
    "arrow_function",
    "function_expression",
    "method_definition",
  ],
  stringTypes: ["string_fragment"],
  narrations: (root) => descendants(root, "expression_statement").filter(isInertText),
  suppressions: (root) =>
    descendants(root, "as_expression", "type_assertion").filter((assertion) =>
      namedChildren(assertion).some((child) => isAssertion(unwrap(child))),
    ),
  escapes: typescriptEscapes,
  imports: (root) => [
    ...descendants(root, "import_statement", "export_statement").flatMap(staticImport),
    ...descendants(root, "call_expression").flatMap(dynamicImport),
  ],
  exports: (root) => namedChildren(root).flatMap(exportedNames),
  openExports: (root) => namedChildren(root).flatMap(openExport),
  logic: (root) => [
    ...descendants(root, ...LOGIC_TYPES),
    ...descendants(root, "binary_expression").filter((expression) =>
      LOGIC_OPERATORS.test(fieldText(expression, "operator") ?? ""),
    ),
  ],
  definitions: () => [],
  childModules: () => [],
  plantableBugs: () => [],
  unbuiltLines: () => [],
};

function isInertText(statement: Node): boolean {
  const [first, ...rest] = namedChildren(statement);
  const only =
    first?.type === "unary_expression" && fieldText(first, "operator") === "void"
      ? first.childForFieldName("argument")
      : first;
  const isText = only?.type === "string" || only?.type === "template_string";
  return isText && rest.length === 0 && !DIRECTIVE_PROLOGUES.has(unquote(only.text));
}

function isAssertion(node: Node): boolean {
  return node.type === "as_expression" || node.type === "type_assertion";
}

function unwrap(node: Node): Node {
  const [inner] = node.type === "parenthesized_expression" ? namedChildren(node) : [];
  return inner === undefined ? node : unwrap(inner);
}

function staticImport(statement: Node): ImportReference[] {
  const source =
    statement.childForFieldName("source") ??
    descendants(statement, "import_require_clause")[0]?.childForFieldName("source");
  if (source === null || source === undefined) {
    return [];
  }
  const specifiers = descendants(statement, "import_specifier", "export_specifier");
  const names = specifiers.flatMap((specifier) => fieldText(specifier, "name") ?? []);
  return [{ line: lineOf(statement), source: unquote(source.text), names }];
}

function dynamicImport(call: Node): ImportReference[] {
  if (!LOADERS.has(fieldText(call, "function") ?? "")) {
    return [];
  }
  const argument = call.childForFieldName("arguments")?.namedChild(0);
  const source = argument?.type === "string" ? unquote(argument.text) : undefined;
  return [{ line: lineOf(call), source, names: [] }];
}

function exportedNames(statement: Node): string[] {
  if (statement.type !== "export_statement") {
    return [];
  }
  const declaration = statement.childForFieldName("declaration");
  if (declaration !== null) {
    return declaredNames(declaration);
  }
  const specifiers = descendants(statement, "export_specifier");
  if (specifiers.length > 0) {
    return specifiers.flatMap(
      (specifier) => fieldText(specifier, "alias") ?? fieldText(specifier, "name") ?? [],
    );
  }
  const isPlainDefault =
    statement.childForFieldName("source") === null &&
    descendants(statement, "export_clause").length === 0;
  return isPlainDefault ? ["default"] : [];
}

function openExport(statement: Node): string[] {
  const isWhole =
    statement.type === "export_statement" &&
    statement.childForFieldName("source") !== null &&
    descendants(statement, "export_clause").length === 0;
  return isWhole ? [fieldText(statement, "source") ?? ""] : [];
}

function declaredNames(declaration: Node): string[] {
  const name = fieldText(declaration, "name");
  if (name !== undefined) {
    return [name];
  }
  return namedChildren(declaration).flatMap((declarator) => fieldText(declarator, "name") ?? []);
}

function unquote(text: string): string {
  return text.slice(1, -1);
}
