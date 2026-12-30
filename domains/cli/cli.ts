import { parseArgs } from "node:util";
import { writeMap } from "../contract/index.ts";
import { loadProject, packIds } from "../project/index.ts";
import { check } from "./check.ts";
import { doctor } from "./doctor.ts";
import { printMatrix } from "./measure.ts";
import { createProject } from "./new.ts";

const USAGE = `forge new <${packIds.join("|")}> <name> [--owner @github-user]   start a project
forge check [--fast | --full | --only <step,step>]   run every check (--fast skips mutation, --full mutates every domain)
forge map                        rewrite DOMAINS.md from the domain contracts
forge doctor [--fix]             check tool versions; --fix installs project tools and git hooks`;

export async function runCli(args: readonly string[], cwd: string): Promise<number> {
  try {
    return await dispatch(args, cwd);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return 1;
  }
}

async function dispatch(args: readonly string[], cwd: string): Promise<number> {
  const { values, positionals } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: {
      fast: { type: "boolean", default: false },
      full: { type: "boolean", default: false },
      domains: { type: "string" },
      only: { type: "string" },
      fix: { type: "boolean", default: false },
      owner: { type: "string" },
    },
  });
  const [command, ...operands] = positionals;
  switch (command) {
    case "new":
      return createProject({ cwd, pack: operands[0], name: operands[1], owner: values.owner });
    case "check":
      return check(await loadProject(cwd), {
        fast: values.fast,
        full: values.full,
        only: values.only?.split(","),
      });
    case "mutation-matrix":
      return printMatrix(await loadProject(cwd), values.domains?.split(",") ?? []);
    case "map":
      console.log(`wrote ${writeMap(await loadProject(cwd))}`);
      return 0;
    case "doctor":
      return doctor(cwd, values.fix);
    default:
      console.error(USAGE);
      return command === undefined ? 0 : 1;
  }
}
