import { basename, extname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Language, Node, Parser } from "web-tree-sitter";
import { descendants, emptySyntax, type LanguageReader, locate, type Syntax } from "./model.ts";
import { scanPlainComments } from "./plain.ts";
import { pythonReader } from "./python.ts";
import { rustReader } from "./rust.ts";
import { typescriptReader } from "./typescript.ts";

interface Grammar {
  readonly locate: () => string;
  readonly reader?: LanguageReader;
}

const typescript: Grammar = {
  locate: () => import.meta.resolve("tree-sitter-typescript/tree-sitter-typescript.wasm"),
  reader: typescriptReader,
};

const yaml: Grammar = {
  locate: () => import.meta.resolve("@tree-sitter-grammars/tree-sitter-yaml/tree-sitter-yaml.wasm"),
};

const grammars: Readonly<Record<string, Grammar>> = {
  ".ts": typescript,
  ".tsx": {
    locate: () => import.meta.resolve("tree-sitter-typescript/tree-sitter-tsx.wasm"),
    reader: typescriptReader,
  },
  ".py": {
    locate: () => import.meta.resolve("tree-sitter-python/tree-sitter-python.wasm"),
    reader: pythonReader,
  },
  ".rs": {
    locate: () => import.meta.resolve("tree-sitter-rust/tree-sitter-rust.wasm"),
    reader: rustReader,
  },
  ".toml": {
    locate: () =>
      import.meta.resolve("@tree-sitter-grammars/tree-sitter-toml/tree-sitter-toml.wasm"),
  },
  ".yml": yaml,
  ".yaml": yaml,
  ".css": { locate: () => import.meta.resolve("tree-sitter-css/tree-sitter-css.wasm") },
  ".html": { locate: () => import.meta.resolve("tree-sitter-html/tree-sitter-html.wasm") },
};

const languages = new Map<Grammar, Promise<Language>>();
let sharedParser: Promise<Parser> | undefined;

const known = new Map<string, Promise<Syntax>>();

export function readSyntax(path: string, text: string): Promise<Syntax> {
  const key = `${extname(path)}\n${basename(path)}\n${text}`;
  const cached = known.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const reading = parse(path, text);
  known.set(key, reading);
  return reading;
}

async function parse(path: string, text: string): Promise<Syntax> {
  const grammar = grammars[extname(path)];
  if (grammar === undefined) {
    return { ...emptySyntax, comments: scanPlainComments(path, text) ?? [] };
  }
  const parser = await loadParser();
  parser.setLanguage(await loadLanguage(grammar));
  const tree = parser.parse(text);
  if (tree === null) {
    throw new Error(`${path}: the parser returned nothing`);
  }
  const syntax = collect(tree.rootNode, grammar.reader);
  tree.delete();
  return syntax;
}

function collect(root: Node, reader: LanguageReader | undefined): Syntax {
  const comments = descendants(root, "comment", "line_comment", "block_comment").map(locate);
  if (reader === undefined) {
    return { ...emptySyntax, comments };
  }
  const facts = {
    escapes: reader.escapes(root),
    imports: reader.imports(root),
    exports: reader.exports(root),
    openExports: reader.openExports(root),
    definitions: reader.definitions(root),
  };
  return {
    ...facts,
    comments,
    hasBehavior: descendants(root, ...reader.behaviorTypes).length > 0,
    narrations: reader.narrations(root).map(locate),
    suppressions: reader.suppressions(root).map(locate),
    childModules: reader.childModules(root),
    strings: descendants(root, ...reader.stringTypes).map(locate),
    logic: reader.logic(root).map(locate),
    plantableBugs: reader.plantableBugs(root),
    unbuiltLines: reader.unbuiltLines(root),
  };
}

function loadParser(): Promise<Parser> {
  sharedParser ??= startParser();
  return sharedParser;
}

async function startParser(): Promise<Parser> {
  const { Parser } = await import("web-tree-sitter");
  await Parser.init();
  return new Parser();
}

function loadLanguage(grammar: Grammar): Promise<Language> {
  const cached = languages.get(grammar);
  if (cached !== undefined) {
    return cached;
  }
  const loading = startLanguage(grammar);
  languages.set(grammar, loading);
  return loading;
}

async function startLanguage(grammar: Grammar): Promise<Language> {
  const { Language } = await import("web-tree-sitter");
  return Language.load(fileURLToPath(grammar.locate()));
}
