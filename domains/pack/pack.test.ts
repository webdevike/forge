import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readContracts } from "../contract/index.ts";
import { loadProject } from "../project/index.ts";
import { createSample } from "../sample/index.ts";
import { stepsFor } from "./index.ts";

test("turns contracts into rules that forbid every edge they do not name", async () => {
  const contract = (dependency: string): string => `# x\n\n## Depends on\n${dependency}\n`;
  using sample = await createSample({
    "domains/a/CONTEXT.md": contract("- none"),
    "domains/b/CONTEXT.md": contract("- `a`: x"),
  });
  const project = await loadProject(sample.root);
  stepsFor(project, readContracts(project));
  const config = readFileSync(`${sample.root}/.forge/.tmp/dependency-cruiser.json`, "utf8");
  const { forbidden } = JSON.parse(config);
  expect(forbidden[0].to.pathNot).toBe("^domains/(a)/");
  expect(forbidden[1].to.pathNot).toBe("^domains/(b|a)/");
});
