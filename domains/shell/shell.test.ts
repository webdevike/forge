import { expect, test } from "bun:test";
import { git, runCommand } from "./index.ts";

test("reports a missing program as a failure that names the remedy", async () => {
  const result = await runCommand(["no-such-program-here"], { cwd: "." });
  expect(result.exitCode).toBe(127);
  expect(result.output).toContain("forge doctor");
});

test("finds the repository from the folder, also inside a git hook of a subfolder", async () => {
  const before = { ...process.env };
  process.env.GIT_DIR = (await git(".", "rev-parse", "--absolute-git-dir"))?.trim();
  process.env.GIT_INDEX_FILE = "no-such-index";
  const folder = await git(import.meta.dir, "rev-parse", "--show-prefix");
  delete process.env.GIT_DIR;
  delete process.env.GIT_INDEX_FILE;
  Object.assign(process.env, before);
  expect(folder).toBe("domains/shell/\n");
});

test("strips colors, so findings read the same everywhere", async () => {
  const script = 'console.log("\\u001b[31mred\\u001b[0m")';
  const result = await runCommand(["bun", "-e", script], { cwd: "." });
  expect(result.stdout).toBe("red\n");
});
