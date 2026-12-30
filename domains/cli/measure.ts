import {
  type KillMatrix,
  type MutationRun,
  runCargoMutants,
  runMutmut,
  runStryker,
} from "../mutation/index.ts";
import { toolFolders } from "../pack/index.ts";
import type { PackId, Project } from "../project/index.ts";

const mutationRunners: Readonly<Record<PackId, (run: MutationRun) => Promise<KillMatrix>>> = {
  "bun-ts": runStryker,
  python: runMutmut,
  rust: runCargoMutants,
};

export function measureMutation(project: Project, domains: readonly string[]): Promise<KillMatrix> {
  return mutationRunners[project.config.pack]({
    root: project.root,
    files: project.files,
    read: project.read,
    domainsFolder: project.config.domains,
    domains,
    searchFirst: toolFolders(project.root),
  });
}

export async function printMatrix(project: Project, domains: readonly string[]): Promise<number> {
  const unknown = domains.filter((domain) => !project.domains.includes(domain));
  if (domains.length === 0 || unknown.length > 0) {
    throw new Error(`no domain called ${unknown.join(", ")} in ${project.root}`);
  }
  console.log(JSON.stringify(await measureMutation(project, domains)));
  return 0;
}
