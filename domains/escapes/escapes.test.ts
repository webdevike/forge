import { expect, test } from "bun:test";
import { loadProject } from "../project/index.ts";
import { createSample } from "../sample/index.ts";
import { checkEscapes } from "./index.ts";

async function linesOf(pack: string, path: string, text: string): Promise<string[]> {
  const settings = { name: "x", pack, domains: "domains", minimumMutationScore: 80 };
  using sample = await createSample({ "forge.json": JSON.stringify(settings), [path]: text });
  const findings = await checkEscapes(await loadProject(sample.root));
  return findings.map(({ where }) => where.replace(`${path}:`, ""));
}

test("lets outside data through only as unknown or straight into a validator", async () => {
  const text = `const a: unknown = JSON.parse(x);
const b = schema.parse(JSON.parse(x));
const c = JSON.parse(x);
const d: Order = await response.json();
const e = (): unknown => JSON.parse(x);
`;
  expect(await linesOf("bun-ts", "domains/a/a.ts", text)).toEqual(["3", "4"]);
});

test("asks product code, not tests, to name the missing item", async () => {
  const text =
    "first = rows[0]\nchosen: Literal[1] = 1\ntotals[key] = 1\nbest = max(x, key=lambda pair: pair[1])\n";
  expect(await linesOf("python", "domains/a/a.py", text)).toEqual(["1"]);
  expect(await linesOf("python", "domains/a/test_a.py", text)).toEqual([]);
});

test("refuses a test that runs only sometimes, and lets a loop of tests be", async () => {
  const text = `if (slow) test("a", run);
test.skipIf(slow)("b", run);
for (const name of names) test(name, run);
`;
  expect(await linesOf("bun-ts", "domains/a/a.test.ts", text)).toEqual(["1", "2"]);
});

test("lets Effect tests run, and refuses the ones switched off by a word or an option", async () => {
  const text = `it.effect("a", run);
it.scoped("b", run, { timeout: 100 });
it.effect.prop("c", { skip: Schema.Int }, run);
layer(Live)("d", (it) => it.effect.each(rows)("e", run));
const live = flag ? Layer.effect(Clock, make) : effect.pipe(other);
it.effect.skip("f", run);
layer(Live)("g", (t) => t.effect.only("h", run));
it.effect.each(rows)("i", run, { skip: true });
it("j", { fails: true }, run);
if (slow) effect("k", run);
`;
  expect(await linesOf("bun-ts", "domains/a/a.test.ts", text)).toEqual(["6", "7", "8", "9", "10"]);
  const repeated = 'it.effect.each([1, 1])("l", run);\n';
  expect(await linesOf("bun-ts", "domains/a/a.test.ts", repeated)).toEqual(["1"]);
});

test("allows platform builds and refuses builds no check compiles", async () => {
  const text = `#[cfg(windows)] fn a() {}
#[cfg(not(debug_assertions))] fn b() {}
#[cfg(any())] fn c() {}
`;
  expect(await linesOf("rust", "domains/a/src/lib.rs", text)).toEqual(["2", "3"]);
});

test("takes a parser argument for checked only when the call validates", async () => {
  const text =
    "a = Order.model_validate(json.loads(x))\nb = Order(json.loads(x))\nc: object = tomllib.loads(x)\n";
  expect(await linesOf("python", "domains/a/a.py", text)).toEqual(["2", "3"]);
});
