import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { git } from "../shell/index.ts";

export interface Sample {
  readonly root: string;
  readonly write: (files: Readonly<Record<string, string>>) => void;
  readonly commit: () => Promise<void>;
  readonly [Symbol.dispose]: () => void;
}

const SETTINGS = {
  name: "sample",
  pack: "bun-ts",
  domains: "domains",
  minimumMutationScore: 80,
};

export async function createSample(files: Readonly<Record<string, string>>): Promise<Sample> {
  const root = mkdtempSync(join(tmpdir(), "forge-sample-"));
  const write = (written: Readonly<Record<string, string>>): void => {
    for (const [path, text] of Object.entries(written)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
  };
  write({ "forge.json": JSON.stringify(SETTINGS), ...files });
  await git(root, "init", "--quiet", "--initial-branch", "main");
  return {
    root,
    write,
    commit: async () => {
      const author = ["-c", "user.name=sample", "-c", "user.email=sample@example.com"];
      await git(root, "add", "--all");
      await git(root, ...author, "commit", "--quiet", "--message", "sample");
    },
    [Symbol.dispose]: () => rmSync(root, { recursive: true, force: true }),
  };
}
