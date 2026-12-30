import { expect, test } from "bun:test";
import { createSample } from "../sample/index.ts";
import { git } from "../shell/index.ts";
import { loadProject, resolveChange } from "./index.ts";

async function changedFiles(root: string): Promise<readonly string[]> {
  return (await resolveChange(await loadProject(root))).files;
}

test("judges a branch as one change, back to where it left main", async () => {
  using sample = await createSample({ "a.txt": "1" });
  await sample.commit();
  await git(sample.root, "switch", "--quiet", "--create", "feature");
  sample.write({ "b.txt": "1" });
  await sample.commit();
  sample.write({ "c.txt": "1" });
  await sample.commit();
  sample.write({ "d.txt": "1" });
  expect(await changedFiles(sample.root)).toEqual(["b.txt", "c.txt", "d.txt"]);
});

test("judges the last commit on a clean main", async () => {
  using sample = await createSample({ "a.txt": "1" });
  await sample.commit();
  sample.write({ "a.txt": "2" });
  await sample.commit();
  expect(await changedFiles(sample.root)).toEqual(["a.txt"]);
});

test("names the packs when forge.json asks for an unknown one", async () => {
  using sample = await createSample({ "forge.json": '{ "pack": "cobol" }' });
  await expect(loadProject(sample.root)).rejects.toThrow(/"bun-ts"|"python"|"rust"/);
});
