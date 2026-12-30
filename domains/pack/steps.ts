import type { Contract } from "../contract/index.ts";
import type { Project } from "../project/index.ts";
import { bunSteps } from "./bun-ts.ts";
import { pythonSteps } from "./python.ts";
import { rustSteps } from "./rust.ts";
import type { Step } from "./step.ts";

export type { Step } from "./step.ts";

export function stepsFor(project: Project, contracts: readonly Contract[]): Step[] {
  switch (project.config.pack) {
    case "bun-ts":
      return bunSteps(project, contracts);
    case "python":
      return pythonSteps(project, contracts);
    case "rust":
      return rustSteps(project);
    default:
      return project.config.pack satisfies never;
  }
}
