import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Contract } from "../contract/index.ts";
import type { Project } from "../project/index.ts";
import { copiesStep } from "./copies.ts";
import { type Step, toolStep } from "./step.ts";
import { TOOLBOX_MODULES, WORK_FOLDER } from "./toolbox.ts";

const KNOWN_NAMES = `${WORK_FOLDER}/enum_members.py`;
const ENUM_BLOCK = /^class \w+\([^)]*(?:Enum|Flag)\b[^)]*\):\n((?:[ \t]+[^\n]*\n|\n)+)/gm;
const ENUM_MEMBER = /^[ \t]+([A-Za-z]\w*)\s*=/gm;
const IMPORT_CONTRACTS = `${WORK_FOLDER}/importlinter.ini`;

export function pythonSteps(project: Project, contracts: readonly Contract[]): Step[] {
  const { root } = project;
  const { domains } = project.config;
  const importContracts = renderImportContracts(basename(domains), contracts);
  mkdirSync(join(root, WORK_FOLDER), { recursive: true });
  writeFileSync(join(root, IMPORT_CONTRACTS), importContracts ?? "");
  writeFileSync(join(root, KNOWN_NAMES), listEnumMembers(project));
  return [
    toolStep(root, "lockfile", [
      { command: ["uv", "lock", "--check"], fix: "run `uv lock` and commit uv.lock" },
    ]),
    toolStep(root, "style", [
      { command: ["ruff", "format", "--check", "."], fix: "run `uv run ruff format .`" },
      {
        command: ["ruff", "check", "."],
        fix: "run `uv run ruff check --fix .`, then fix by hand what it leaves",
      },
    ]),
    toolStep(
      root,
      "types",
      ["Darwin", "Linux", "Windows"].map((platform) => ({
        command: [
          "bun",
          `${TOOLBOX_MODULES}/pyright/index.js`,
          "--warnings",
          "--pythonplatform",
          platform,
        ],
        fix: "make the types tell the truth: narrow or validate the value instead of casting it",
      })),
    ),
    ...(importContracts === undefined
      ? []
      : [
          toolStep(root, "boundaries", [
            {
              command: ["lint-imports", "--config", IMPORT_CONTRACTS, "--no-cache"],
              fix: 'import only from domains that "Depends on" names in CONTEXT.md',
            },
          ]),
        ]),
    toolStep(root, "unused", [
      {
        command: ["deptry", "."],
        fix: "remove the unused dependency, or declare the one you import in pyproject.toml",
      },
      {
        command: ["vulture", domains, KNOWN_NAMES],
        fix: "delete it; if only tests use it, delete those tests too",
      },
    ]),
    copiesStep(project),
    toolStep(root, "tests", [
      {
        command: ["pytest", "-q", domains],
        fix: "fix the code, or the test if the promise changed",
      },
    ]),
  ];
}

function renderImportContracts(
  packageName: string,
  contracts: readonly Contract[],
): string | undefined {
  const blocks = contracts.flatMap((contract) => {
    const forbidden = contracts
      .map((other) => other.domain)
      .filter((other) => other !== contract.domain && !contract.dependsOn.includes(other));
    return forbidden.length === 0
      ? []
      : [
          [
            `[importlinter:contract:${contract.domain}]`,
            `name = ${contract.domain} may import only: ${contract.dependsOn.join(", ") || "itself"}`,
            "type = forbidden",
            `source_modules = ${packageName}.${contract.domain}`,
            "forbidden_modules =",
            ...forbidden.map((other) => `    ${packageName}.${other}`),
            "allow_indirect_imports = True",
          ].join("\n"),
        ];
  });
  return blocks.length === 0
    ? undefined
    : [`[importlinter]\nroot_package = ${packageName}`, ...blocks, ""].join("\n\n");
}

function listEnumMembers(project: Project): string {
  const members = project.files
    .filter((file) => file.endsWith(".py"))
    .flatMap((file) => [...project.read(file).matchAll(ENUM_BLOCK)])
    .flatMap(([, block = ""]) => [...block.matchAll(ENUM_MEMBER)])
    .map(([, member]) => `_.${member}\n`);
  return [...new Set(members)].join("");
}
