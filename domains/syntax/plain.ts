import { basename, extname } from "node:path";
import type { Located } from "./model.ts";

const JSON_COMMENTS =
  /(?<comment>"(?:[_$@]\w*(?:comment|note)\w*|\/\/[^"]*|#[^"]*)"\s*:\s*"(?:\\.|[^"\\\n])*")|"(?:\\.|[^"\\\n])*"|(?<slashes>\/\/[^\n]*|\/\*[\s\S]*?\*\/)/gi;
const SQL_COMMENTS =
  /'(?:''|[^'])*'|"[^"]*"|`[^`]*`|\[[^\]\n]*\]|(?<comment>--[^\n]*|\/\*[\s\S]*?\*\/)/g;
const LINE_COMMENTS = /(?<=^|\n)(?<comment>[ \t]*[#;][^\n]*)/g;

const byExtension: Readonly<Record<string, RegExp>> = {
  ".json": JSON_COMMENTS,
  ".jsonc": JSON_COMMENTS,
  ".json5": JSON_COMMENTS,
  ".sql": SQL_COMMENTS,
  ".ini": LINE_COMMENTS,
  ".cfg": LINE_COMMENTS,
  ".conf": LINE_COMMENTS,
  ".config": LINE_COMMENTS,
  ".properties": LINE_COMMENTS,
  ".env": LINE_COMMENTS,
};
const LINE_COMMENT_FILES =
  /^(Dockerfile.*|.*\.dockerfile|Makefile|justfile|\..*ignore|\.gitattributes|\.env.*|CODEOWNERS)$/i;

export function scanPlainComments(path: string, text: string): Located[] | undefined {
  const pattern =
    byExtension[extname(path)] ??
    (LINE_COMMENT_FILES.test(basename(path)) ? LINE_COMMENTS : undefined);
  if (pattern === undefined) {
    return undefined;
  }
  return [...text.matchAll(pattern)].flatMap((match) => {
    const comment = match.groups?.comment ?? match.groups?.slashes;
    const line = text.slice(0, match.index).split("\n").length;
    return comment === undefined ? [] : [{ line, text: comment.trim() }];
  });
}
