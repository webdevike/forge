import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Contract } from "../contract/index.ts";
import type { Project } from "../project/index.ts";
import { copiesStep } from "./copies.ts";
import { type Step, toolStep } from "./step.ts";
import { TOOLBOX_MODULES, WORK_FOLDER } from "./toolbox.ts";

const PINNED_BUN = `${TOOLBOX_MODULES}/.bin/bun`;
const CRUISER_CONFIG = `${WORK_FOLDER}/dependency-cruiser.json`;
const SKIPPED_TESTS = /^\s*[1-9]\d* (skip|todo)$/m;

export function bunSteps(project: Project, contracts: readonly Contract[]): Step[] {
  writeCruiserConfig(project, contracts);
  const { root } = project;
  const { domains } = project.config;
  return [
    toolStep(root, "lockfile", [
      {
        command: [PINNED_BUN, "install", "--frozen-lockfile", "--dry-run"],
        fix: "run `bun install` and commit bun.lock",
      },
    ]),
    toolStep(root, "style", [
      {
        command: [PINNED_BUN, "fmt", "--no-script", "--check"],
        fix: `run \`${PINNED_BUN} fmt\``,
      },
      {
        command: [PINNED_BUN, "lint", "--no-script", "--format", "agent"],
        fix: `run \`${PINNED_BUN} lint --fix\`, then fix by hand what it leaves`,
      },
    ]),
    toolStep(root, "types", [
      {
        command: [PINNED_BUN, "check", "--no-script", "--no-pretty", "--project", "tsconfig.json"],
        fix: "make the types tell the truth: narrow or validate the value instead of casting it",
      },
    ]),
    toolStep(root, "boundaries", [
      {
        command: ["depcruise", "--config", CRUISER_CONFIG, domains],
        fix: 'import only through index.ts of a domain that "Depends on" names; break cycles by extracting the shared part',
      },
    ]),
    toolStep(root, "unused", [
      {
        command: ["knip", "--no-config-hints", "--config", ".forge/knip.json"],
        fix: "delete the unused export, file or dependency",
      },
      {
        command: ["knip", "--no-config-hints", "--config", ".forge/knip.json", "--production"],
        fix: "delete it, or stop exporting it: only tests use it",
      },
    ]),
    copiesStep(project),
    toolStep(root, "tests", [
      {
        command: [PINNED_BUN, "test", domains],
        refuses: SKIPPED_TESTS,
        fix: "fix the code, or the test if the promise changed; make a skipped test run, or delete it",
      },
    ]),
  ];
}

function writeCruiserConfig(project: Project, contracts: readonly Contract[]): void {
  const { domains } = project.config;
  const boundaries = contracts.map((contract) => ({
    name: `${contract.domain}-may-import-only-${contract.dependsOn.join("-") || "itself"}`,
    severity: "error",
    from: { path: `^${domains}/${contract.domain}/` },
    to: {
      path: `^${domains}/`,
      pathNot: `^${domains}/(${[contract.domain, ...contract.dependsOn].join("|")})/`,
    },
  }));
  const config = {
    forbidden: [
      ...boundaries,
      {
        name: "import-domains-through-index",
        severity: "error",
        from: { path: `^${domains}/([^/]+)/` },
        to: { path: `^${domains}/`, pathNot: [`^${domains}/$1/`, `^${domains}/[^/]+/index\\.ts$`] },
      },
      {
        name: "code-does-not-import-tests",
        severity: "error",
        from: { pathNot: "\\.test\\.tsx?$" },
        to: { path: "\\.test\\.tsx?$" },
      },
      { name: "no-cycles", severity: "error", from: {}, to: { circular: true } },
      { name: "every-import-resolves", severity: "error", from: {}, to: { couldNotResolve: true } },
    ],
    options: {
      tsPreCompilationDeps: true,
      tsConfig: { fileName: "tsconfig.json" },
      doNotFollow: { path: "node_modules" },
      enhancedResolveOptions: {
        exportsFields: ["exports"],
        conditionNames: ["bun", "import", "node", "default", "types"],
      },
      builtInModules: { add: ["bun", "bun:test", "bun:sqlite", "bun:ffi", "bun:jsc"] },
    },
  };
  mkdirSync(join(project.root, WORK_FOLDER), { recursive: true });
  writeFileSync(join(project.root, CRUISER_CONFIG), JSON.stringify(config, null, 2));
}
