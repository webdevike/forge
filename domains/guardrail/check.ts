import type { Change, Finding, Project } from "../project/index.ts";
import { changesGuardedKeys, isManifest } from "./manifest.ts";
import { isProtected } from "./protected.ts";

const MARKER = "forge.json";
const LISTED_FILES = 3;

export interface GuardrailResult {
  readonly findings: readonly Finding[];
  readonly guardrailFiles: readonly string[];
}

export async function checkGuardrails(project: Project, change: Change): Promise<GuardrailResult> {
  const isAdoption = change.base === undefined || (await change.readBase(MARKER)) === undefined;
  if (isAdoption) {
    return { findings: [], guardrailFiles: [] };
  }
  const judged = await Promise.all(
    change.files.map(async (path) => ({ path, isGuarded: await isGuarded(project, change, path) })),
  );
  const guardrailFiles = judged.filter(({ isGuarded: guarded }) => guarded).map(({ path }) => path);
  const otherFiles = judged.filter(({ isGuarded: guarded }) => !guarded).map(({ path }) => path);
  if (otherFiles.length === 0) {
    return { findings: [], guardrailFiles };
  }
  const others = otherFiles.slice(0, LISTED_FILES).join(", ");
  const hidden = otherFiles.length - LISTED_FILES;
  return {
    guardrailFiles,
    findings: guardrailFiles.map((where) => ({
      where,
      problem: `a guardrail changed together with ${others}${hidden > 0 ? ` and ${hidden} more` : ""}`,
      fix: "restore it here; propose the guardrail change alone, for the owner to approve (.forge/handbook/guardrails.md)",
    })),
  };
}

async function isGuarded(project: Project, change: Change, path: string): Promise<boolean> {
  if (project.config.exemptFolders.some((folder) => path.startsWith(`${folder.path}/`))) {
    return false;
  }
  if (isProtected(path)) {
    return true;
  }
  if (!isManifest(path)) {
    return false;
  }
  const after = project.files.includes(path) ? project.read(path) : undefined;
  return changesGuardedKeys(path, await change.readBase(path), after);
}
