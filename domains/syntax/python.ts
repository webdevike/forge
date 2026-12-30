import type { Node } from "web-tree-sitter";
import {
  descendants,
  fieldText,
  type ImportReference,
  type LanguageReader,
  lineOf,
  namedChildren,
} from "./model.ts";
import { plantPythonBugs } from "./plantable.ts";
import { pythonEscapes } from "./python-escapes.ts";

const TEXT_NODES = new Set(["string", "concatenated_string"]);
const SUPPRESSING_MARK = /(^|\.)mark\.(skip|skipif|xfail)$|^pytest\.(skip|xfail|importorskip)$/;
const SUPPRESSING_CALL = /^(skip|xfail|importorskip)$/;
const WARNING_FILTER = /(^|\.)(filterwarnings|simplefilter)$/;
const LOGIC_TYPES = [
  "class_definition",
  "lambda",
  "for_statement",
  "while_statement",
  "match_statement",
  "conditional_expression",
  "binary_operator",
  "boolean_operator",
];

export const pythonReader: LanguageReader = {
  behaviorTypes: ["function_definition", "lambda"],
  stringTypes: ["string_content"],
  narrations: (root) => descendants(root, "expression_statement").filter(isInertText),
  suppressions: (root) => {
    const pytestNames = importsFromPytest(root);
    return [
      ...descendants(root, "attribute").filter((attribute) =>
        SUPPRESSING_MARK.test(attribute.text),
      ),
      ...descendants(root, "call").filter((call) => silences(call, pytestNames)),
      ...descendants(root, "decorator").filter((decorator) =>
        /no_type_check$/.test(decorator.text),
      ),
    ];
  },
  escapes: pythonEscapes,
  imports: (root) => [
    ...descendants(root, "import_statement").flatMap(plainImport),
    ...descendants(root, "import_from_statement").map(fromImport),
  ],
  exports: (root) => namedChildren(root).flatMap(declaredAll),
  openExports: () => [],
  logic: (root) => [
    ...descendants(root, ...LOGIC_TYPES),
    ...descendants(root, "function_definition").filter((definition) => {
      return fieldText(definition, "name") !== "main";
    }),
    ...descendants(root, "if_statement").filter(
      (branch) => !/^__name__ == ["']__main__["']$/.test(fieldText(branch, "condition") ?? ""),
    ),
  ],
  definitions: (root) =>
    namedChildren(root).flatMap((statement) => {
      const definition =
        statement.type === "decorated_definition"
          ? statement.childForFieldName("definition")
          : statement;
      const isFunction = definition?.type === "function_definition";
      const name = isFunction ? fieldText(definition, "name") : undefined;
      return name === undefined
        ? []
        : [{ line: lineOf(statement), text: name, isDecorated: definition !== statement }];
    }),
  childModules: () => [],
  plantableBugs: plantPythonBugs,
  unbuiltLines: () => [],
};

function isInertText(statement: Node): boolean {
  const [first, ...rest] = namedChildren(statement);
  const isDiscarded = first?.type === "assignment" && fieldText(first, "left") === "_";
  const only = isDiscarded ? first.childForFieldName("right") : first;
  return rest.length === 0 && TEXT_NODES.has(only?.type ?? "");
}

function importsFromPytest(root: Node): string[] {
  return descendants(root, "import_from_statement")
    .map(fromImport)
    .flatMap(({ source, names }) => (source === "pytest" ? names : []));
}

function silences(call: Node, pytestNames: readonly string[]): boolean {
  const callee = fieldText(call, "function") ?? "";
  const argument = fieldText(call, "arguments") ?? "";
  return (
    (SUPPRESSING_CALL.test(callee) && pytestNames.includes(callee)) ||
    (WARNING_FILTER.test(callee) && /^\(\s*["']ignore/.test(argument))
  );
}

function plainImport(statement: Node): ImportReference[] {
  return namedChildren(statement).map((name) => ({
    line: lineOf(statement),
    source: fieldText(name, "name") ?? name.text,
    names: [],
  }));
}

function fromImport(statement: Node): ImportReference {
  const names = statement
    .childrenForFieldName("name")
    .flatMap((name) => (name === null ? [] : [fieldText(name, "name") ?? name.text]));
  const isWildcard = descendants(statement, "wildcard_import").length > 0;
  return {
    line: lineOf(statement),
    source: fieldText(statement, "module_name"),
    names: isWildcard ? ["*"] : names,
  };
}

function declaredAll(statement: Node): string[] {
  const [assignment] = statement.type === "expression_statement" ? namedChildren(statement) : [];
  if (assignment?.type !== "assignment" || fieldText(assignment, "left") !== "__all__") {
    return [];
  }
  const value = assignment.childForFieldName("right");
  return value === null ? [] : descendants(value, "string_content").map((content) => content.text);
}
