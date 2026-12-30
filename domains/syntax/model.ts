import type { Node } from "web-tree-sitter";

export interface Located {
  readonly line: number;
  readonly text: string;
}

export interface ImportReference {
  readonly line: number;
  readonly source: string | undefined;
  readonly names: readonly string[];
}

export type EscapeRule =
  | "conditional test"
  | "hidden dead code"
  | "generated item"
  | "hidden load"
  | "repeated example"
  | "silent test"
  | "type claim"
  | "unchecked index"
  | "unchecked json"
  | "unseen build";

export interface Escape extends Located {
  readonly rule: EscapeRule;
}

export interface Definition extends Located {
  readonly isDecorated: boolean;
}

export interface PlantableBug {
  readonly line: number;
  readonly lastLine: number;
  readonly start: number;
  readonly end: number;
  readonly replacement: string;
  readonly functionLines: readonly [number, number];
  readonly isAlwaysPlanted: boolean;
}

export interface Syntax {
  readonly comments: readonly Located[];
  readonly narrations: readonly Located[];
  readonly suppressions: readonly Located[];
  readonly escapes: readonly Escape[];
  readonly imports: readonly ImportReference[];
  readonly exports: readonly string[];
  readonly openExports: readonly string[];
  readonly strings: readonly Located[];
  readonly logic: readonly Located[];
  readonly definitions: readonly Definition[];
  readonly childModules: readonly string[];
  readonly plantableBugs: readonly PlantableBug[];
  readonly unbuiltLines: readonly (readonly [number, number])[];
  readonly hasBehavior: boolean;
}

export interface LanguageReader {
  readonly behaviorTypes: readonly string[];
  readonly stringTypes: readonly string[];
  readonly narrations: (root: Node) => Node[];
  readonly suppressions: (root: Node) => Node[];
  readonly escapes: (root: Node) => Escape[];
  readonly imports: (root: Node) => ImportReference[];
  readonly exports: (root: Node) => string[];
  readonly openExports: (root: Node) => string[];
  readonly logic: (root: Node) => Node[];
  readonly definitions: (root: Node) => Definition[];
  readonly childModules: (root: Node) => string[];
  readonly plantableBugs: (root: Node) => PlantableBug[];
  readonly unbuiltLines: (root: Node) => [number, number][];
}

export const emptySyntax: Syntax = {
  comments: [],
  narrations: [],
  suppressions: [],
  escapes: [],
  imports: [],
  exports: [],
  openExports: [],
  strings: [],
  logic: [],
  definitions: [],
  childModules: [],
  plantableBugs: [],
  unbuiltLines: [],
  hasBehavior: false,
};

export function lineOf(node: Node): number {
  return node.startPosition.row + 1;
}

export function locate(node: Node): Located {
  return { line: lineOf(node), text: node.text };
}

export function escapesOf(rule: EscapeRule, nodes: readonly Node[]): Escape[] {
  return nodes.map((node) => ({ rule, ...locate(node) }));
}

export function namedChildren(node: Node): Node[] {
  return node.namedChildren.filter((child) => child !== null);
}

export function descendants(root: Node, ...types: string[]): Node[] {
  return root.descendantsOfType(types).filter((node) => node !== null);
}

export function fieldText(node: Node, field: string): string | undefined {
  return node.childForFieldName(field)?.text;
}

export function ancestors(node: Node): Node[] {
  return node.parent === null ? [] : [node.parent, ...ancestors(node.parent)];
}
