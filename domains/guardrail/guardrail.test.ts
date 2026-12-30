import { expect, test } from "bun:test";
import { loadProject, resolveChange } from "../project/index.ts";
import { createSample } from "../sample/index.ts";
import { checkGuardrails } from "./index.ts";

const manifest = (extra: object): string => JSON.stringify({ name: "sample", ...extra });

async function judge(changed: Readonly<Record<string, string>>): Promise<[string[], string[]]> {
  using sample = await createSample({
    ".oxlintrc.json": "{}",
    "package.json": manifest({}),
    "domains/a/index.ts": "export const one = 1;\n",
  });
  await sample.commit();
  sample.write(changed);
  const project = await loadProject(sample.root);
  const { findings, guardrailFiles } = await checkGuardrails(project, await resolveChange(project));
  return [findings.map(({ where }) => where), [...guardrailFiles]];
}

test("lets a guardrail change through alone and says it is one", async () => {
  expect(await judge({ ".oxlintrc.json": '{ "rules": {} }' })).toEqual([[], [".oxlintrc.json"]]);
});

test("lets a feature add a dependency", async () => {
  const changed = { "package.json": manifest({ dependencies: { zod: "4.6.7" } }), "notes.md": "x" };
  expect(await judge(changed)).toEqual([[], []]);
});

test("refuses tool settings slipped into the manifest or a nested config", async () => {
  const [manifestFindings] = await judge({
    "package.json": manifest({ knip: {} }),
    "notes.md": "x",
  });
  const [nestedFindings] = await judge({ "domains/a/.oxlintrc.json": "{}", "notes.md": "x" });
  expect(manifestFindings).toEqual(["package.json"]);
  expect(nestedFindings).toEqual(["domains/a/.oxlintrc.json"]);
});
