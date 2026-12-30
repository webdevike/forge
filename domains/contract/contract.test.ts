import { expect, test } from "bun:test";
import { loadProject } from "../project/index.ts";
import { createSample } from "../sample/index.ts";
import { checkContracts, readContracts, renderMap } from "./index.ts";

const contract = (name: string, output: string, dependency: string): string =>
  `# ${name}\n\n## Purpose\nx\n\n## Inputs\nx\n\n## Outputs\n${output}\n\n## Check\n\`bun test domains/${name}\`\n\n## Depends on\n${dependency}\n`;

const files = {
  "domains/a/CONTEXT.md": contract("a", "- `one`: x", "- none"),
  "domains/a/index.ts": "export const one = 1;\n",
  "domains/b/CONTEXT.md": contract("b", "- `two`: x", "- `a`: x"),
  "domains/b/b.test.ts": 'import { two } from "./index.ts";\n',
  "domains/b/index.ts": 'import { one } from "../a/index.ts";\nexport const two = one + 1;\n',
};

async function problemsOf(changed: Readonly<Record<string, string>>): Promise<string[]> {
  using sample = await createSample({ ...files, ...changed });
  sample.write({ "DOMAINS.md": renderMap(readContracts(await loadProject(sample.root))) });
  return (await checkContracts(await loadProject(sample.root))).map(({ problem }) => problem);
}

test("accepts contracts that match the code", async () => {
  expect(await problemsOf({})).toEqual([]);
});

test("names both ends of a cycle", async () => {
  const problems = await problemsOf({
    "domains/a/CONTEXT.md": contract("a", "- `one`: x", "- `b`: x"),
    "domains/a/index.ts": 'export type { two } from "../b/index.ts";\nexport const one = 1;\n',
  });
  expect(problems).toContain("a depends on itself through other domains");
  expect(problems).toContain("b depends on itself through other domains");
});

test("refuses a contract over its budget", async () => {
  const problems = await problemsOf({
    "domains/a/CONTEXT.md": contract("a", `- \`one\`: ${"word ".repeat(400)}`, "- none"),
  });
  expect(problems).toEqual([expect.stringMatching(/over the budget of 400/)]);
});

test("refuses a mention of a file that is gone", async () => {
  const problems = await problemsOf({
    "domains/a/CONTEXT.md": contract("a", "- `one`: see `domains/a/old.ts`", "- none"),
  });
  expect(problems).toEqual(["names domains/a/old.ts, which does not exist"]);
});

test("refuses a module name computed at run time", async () => {
  const problems = await problemsOf({
    "domains/a/load.ts": "export const load = (name: string) => import(name);\n",
  });
  expect(problems).toEqual([expect.stringMatching(/computed at run time/)]);
});
