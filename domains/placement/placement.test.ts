import { expect, test } from "bun:test";
import { symlinkSync } from "node:fs";
import { loadProject } from "../project/index.ts";
import { createSample } from "../sample/index.ts";
import { checkPlacement } from "./index.ts";

test("refuses code the other checks would not see", async () => {
  using sample = await createSample({
    "lib/helper.ts": "export const a = 1;\n",
    "domains/a/index.ts": "export const a = 1;\n",
    "domains/a/fast.js": "export const b = 1;\n",
    "domains/a/types.d.ts": "declare const c: number;\n",
    "domains/a/package.json": "{}",
  });
  symlinkSync("../../lib/helper.ts", `${sample.root}/domains/a/link.ts`);
  const findings = await checkPlacement(await loadProject(sample.root));
  expect(findings.map(({ where }) => where).sort()).toEqual([
    "domains/a/fast.js",
    "domains/a/link.ts",
    "domains/a/package.json",
    "domains/a/types.d.ts",
    "lib/helper.ts",
  ]);
});

test("asks for a test only where there is behavior", async () => {
  using sample = await createSample({
    "domains/shapes/index.ts": "export type Side = 1 | 2;\n",
    "domains/maths/index.ts": "export const double = (n: number): number => n * 2;\n",
  });
  const findings = await checkPlacement(await loadProject(sample.root));
  expect(findings.map(({ where }) => where)).toEqual(["domains/maths"]);
});
