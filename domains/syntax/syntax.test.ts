import { expect, test } from "bun:test";
import { readSyntax } from "./index.ts";

const textsOf = (found: readonly { text: string }[]): string[] =>
  found.map(({ text }) => text.trim());

test("tells a comment from a string that looks like one", async () => {
  const source = 'export const link = "https://example.com"; // home';
  expect(textsOf((await readSyntax("a.ts", source)).comments)).toEqual(["// home"]);
});

test("sees comments inside Rust raw strings as text and inside macros as comments", async () => {
  const source = 'const A: &str = r#"// no"#;\nmacro_rules! m { () => { /* yes */ } }';
  expect(textsOf((await readSyntax("a.rs", source)).comments)).toEqual(["/* yes */"]);
});

test("ignores a hash inside a YAML block and finds the one after it", async () => {
  const source = "run: |\n  # in the script\nname: x # why\n";
  expect(textsOf((await readSyntax("a.yml", source)).comments)).toEqual(["# why"]);
});

test("ignores slashes inside a JSON string", async () => {
  const source = '{ "a": "http://x" /* why */ }';
  expect(textsOf((await readSyntax("a.json", source)).comments)).toEqual(["/* why */"]);
});

test("reads every way TypeScript loads a module", async () => {
  const source = `import a from "./a.ts";
export { b } from "./b.ts";
import type { C } from "./c.ts";
const d = await import("./d.ts");
const e = await import(name);`;
  const { imports } = await readSyntax("a.ts", source);
  expect(imports.map((reference) => reference.source)).toEqual([
    "./a.ts",
    "./b.ts",
    "./c.ts",
    "./d.ts",
    undefined,
  ]);
});

test("lists public names under the name a caller uses", async () => {
  const typescript = 'export { a as b } from "./a.ts"; export const c = 1; const hidden = 2;';
  const python = '__all__ = ["A", "b"]\nhidden = 1\n';
  const rust = "pub use m::{A, B as C}; pub fn d() {} pub(crate) fn hidden() {}";
  expect((await readSyntax("index.ts", typescript)).exports).toEqual(["b", "c"]);
  expect((await readSyntax("__init__.py", python)).exports).toEqual(["A", "b"]);
  expect((await readSyntax("lib.rs", rust)).exports).toEqual(["A", "C", "d"]);
});
