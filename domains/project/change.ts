import { git, gitLines } from "../shell/index.ts";
import type { Project } from "./project.ts";

export interface Change {
  readonly base: string | undefined;
  readonly files: readonly string[];
  readonly readBase: (path: string) => Promise<string | undefined>;
  readonly changedLines: (path: string) => Promise<(line: number) => boolean>;
}

const HUNK = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm;

const TRUNKS = ["origin/HEAD", "origin/main", "origin/master", "main", "master"];
const UNSET_BASE = /^0*$/;

export async function resolveChange(project: Project): Promise<Change> {
  const base = await resolveBase(project.root);
  if (base === undefined) {
    return {
      base,
      files: project.files,
      readBase: () => Promise.resolve(undefined),
      changedLines: () => Promise.resolve(() => true),
    };
  }
  const tracked = await gitLines(
    project.root,
    "diff",
    "--name-only",
    "--no-renames",
    "--relative",
    "-z",
    base,
  );
  const untracked = await gitLines(
    project.root,
    "ls-files",
    "-z",
    "--others",
    "--exclude-standard",
  );
  return {
    base,
    files: [...new Set([...tracked, ...untracked])].sort(),
    readBase: (path) => git(project.root, "show", `${base}:./${path}`),
    changedLines: async (path) => {
      if (untracked.includes(path)) {
        return () => true;
      }
      const patch = (await git(project.root, "diff", "--unified=0", base, "--", path)) ?? "";
      const hunks = [...patch.matchAll(HUNK)].map(([, start, length = "1"]) => {
        return { start: Number(start), end: Number(start) + Number(length) };
      });
      return (line) => hunks.some(({ start, end }) => line >= start && line < end);
    },
  };
}

async function resolveBase(root: string): Promise<string | undefined> {
  const requested = process.env.FORGE_BASE ?? "";
  if (!UNSET_BASE.test(requested)) {
    const commit = await mergeBase(root, requested);
    if (commit === undefined) {
      throw new Error(`FORGE_BASE=${requested} is not a commit in this clone; fetch it first`);
    }
    return commit;
  }
  const head = await commitOf(root, "HEAD");
  if (head === undefined) {
    return undefined;
  }
  for (const trunk of TRUNKS) {
    const commit = await mergeBase(root, trunk);
    if (commit !== undefined && commit !== head) {
      return commit;
    }
  }
  const isDirty = (await gitLines(root, "status", "--porcelain", "-z")).length > 0;
  return isDirty ? head : await commitOf(root, "HEAD~1");
}

async function mergeBase(root: string, ref: string): Promise<string | undefined> {
  return (await git(root, "merge-base", ref, "HEAD"))?.trim();
}

async function commitOf(root: string, ref: string): Promise<string | undefined> {
  return (await git(root, "rev-parse", "--verify", "--quiet", `${ref}^{commit}`))?.trim();
}
