import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync } from "node:fs";
import { delimiter, join } from "node:path";
import { loadProject } from "../project/index.ts";
import { createSample, type Sample } from "../sample/index.ts";
import { findMutationHost, runOnHost } from "./index.ts";

const SETTINGS = ".config/forge/machine.json";
const LOCAL_SSH = `#!/bin/sh
while [ "$1" = -o ]; do shift 2; done
[ "$1" = laptop ] || { echo "$1 is away" >&2; exit 255; }
shift
cd "$HOME" && exec sh -c "$*"
`;
const ENGINE = `
import { existsSync } from "node:fs";
if (process.argv.includes("broken")) throw new Error("the tests fail there");
const { stdout } = Bun.spawnSync(["git", "ls-files", "--cached", "--others", "--exclude-standard"]);
const installed = ["../../node_modules/lib/index.js", "../../.env"].filter((path) => existsSync(path));
const files = [...stdout.toString().trim().split("\\n"), ...installed];
const declaration = process.argv.slice(2).join(" ");
console.log(JSON.stringify({ mutants: [], tests: files.map((file) => ({ id: file, file, declaration })) }));
`;
const before = { ...process.env };
let machine: Sample;

beforeEach(async () => {
  machine = await createSample({ "bin/ssh": LOCAL_SSH });
  chmodSync(join(machine.root, "bin/ssh"), 0o755);
  process.env.HOME = machine.root;
  process.env.PATH = [join(machine.root, "bin"), before.PATH].join(delimiter);
  delete process.env.FORGE_MUTATION_HOST;
});

afterEach(() => {
  machine[Symbol.dispose]();
  Object.assign(process.env, before);
});

async function measureOn(address: string, sample: Sample, domain = "a"): Promise<unknown> {
  const project = await loadProject(join(sample.root, "apps/api"));
  const engine = join(project.root, ".forge/forge.js");
  return runOnHost({ address, scratch: "copies of forge" }, project, [domain], engine);
}

const createRepository = (): Promise<Sample> =>
  createSample({
    "apps/api/forge.json": JSON.stringify({
      name: "@shop/api",
      pack: "bun-ts",
      domains: "domains",
      minimumMutationScore: 80,
    }),
    "apps/api/.forge/forge.js": ENGINE,
    "apps/api/domains/a/index.ts": "",
    "node_modules/lib/index.js": "",
    ".env": "SECRET=1",
    ".gitignore": "node_modules/\n.env\n",
  });

test("measures the files as they are now, with their packages and without secrets", async () => {
  using sample = await createRepository();
  await sample.commit();
  await measureOn("laptop", sample);
  sample.write({ "apps/api/domains/a/new.ts": "" });
  const expected = [
    ".forge/forge.js",
    "domains/a/index.ts",
    "domains/a/new.ts",
    "forge.json",
    "../../node_modules/lib/index.js",
  ].map((file) => ({ id: file, file, declaration: "mutation-matrix --domains a" }));
  const matrix = await measureOn("laptop", sample);
  expect(matrix).toEqual({ mutants: [], tests: expect.arrayContaining(expected) });
  expect(JSON.stringify(matrix)).not.toContain(".env");
});

test("fails when the host is away or its run fails", async () => {
  using sample = await createRepository();
  await expect(measureOn("nobody", sample)).rejects.toThrow("nobody is away");
  await expect(measureOn("laptop", sample, "broken")).rejects.toThrow("the tests fail there");
});

test("takes the host from the machine's settings unless the environment names one", async () => {
  expect(await findMutationHost()).toBeUndefined();
  machine.write({ [SETTINGS]: '{ "mutationHost": "laptop", "scratch": "~/copies" }' });
  expect(await findMutationHost()).toEqual({ address: "laptop", scratch: "copies" });
  process.env.FORGE_MUTATION_HOST = "tower";
  expect(await findMutationHost()).toEqual({ address: "tower", scratch: "copies" });
  process.env.FORGE_MUTATION_HOST = "";
  expect(await findMutationHost()).toBeUndefined();
});

test("refuses misspelled settings instead of running here", async () => {
  machine.write({ [SETTINGS]: '{ "mutationhost": "laptop" }' });
  await expect(findMutationHost()).rejects.toThrow("machine.json is not valid");
});
