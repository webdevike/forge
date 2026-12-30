import { expect, test } from "bun:test";
import { loadProject } from "../project/index.ts";
import { createSample } from "../sample/index.ts";
import { checkComments } from "./index.ts";

const settings = {
  name: "sample",
  pack: "bun-ts",
  domains: "domains",
  minimumMutationScore: 80,
};

async function placesOf(files: Readonly<Record<string, string>>): Promise<string[]> {
  using sample = await createSample(files);
  return (await checkComments(await loadProject(sample.root))).map(({ where }) => where);
}

test("allows a shebang and a license header, and nothing dressed up as one", async () => {
  const header = "#!/usr/bin/env bun\n// SPDX-License-Identifier: MIT\n// Copyright 2026 Forge\n";
  const files = {
    "domains/a/good.ts": `${header}export const a = 1;\n`,
    "domains/a/bad.ts": "// Copyright 2026 Forge\n\n// because the API is odd\n",
    "domains/a/sly.ts": "/* SPDX-License-Identifier: MIT\n this loop retries */\n",
  };
  expect(await placesOf(files)).toEqual(["domains/a/bad.ts:3", "domains/a/sly.ts:1"]);
});

test("accepts a directive only for the file, text and reason on record", async () => {
  const text = "// eslint-disable-next-line no-console -- prints";
  const approve = (reason: string): string =>
    JSON.stringify({ ...settings, approvedDirectives: [{ file: "domains/a/a.ts", text, reason }] });
  const files = { "domains/a/a.ts": text, "domains/a/b.ts": text };
  const approved = await placesOf({ ...files, "forge.json": approve("the command prints") });
  const unexplained = await placesOf({ ...files, "forge.json": approve(" ") });
  expect(approved).toEqual(["domains/a/b.ts:1"]);
  expect(unexplained).toEqual(["domains/a/a.ts:1", "domains/a/b.ts:1"]);
});
