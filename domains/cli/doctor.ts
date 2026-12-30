import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { type Requirement, requirementsFor, toolFolders } from "../pack/index.ts";
import { loadProject, type PackId, packIds, type Project } from "../project/index.ts";
import { git, runCommand } from "../shell/index.ts";

const packageFile = z.object({
  version: z.string().optional(),
  devDependencies: z.record(z.string(), z.string()).default({}),
});

interface Setup {
  readonly name: string;
  readonly isDone: () => Promise<boolean> | boolean;
  readonly command: readonly [string, ...string[]];
}

export async function doctor(root: string, shouldFix: boolean): Promise<number> {
  if (!(existsSync(join(root, "forge.json")) && existsSync(join(root, ".forge", "forge.js")))) {
    return reportPacks(root);
  }
  const project = await loadProject(root);
  const missing = await reportTools(root, requirementsFor([project.config.pack]));
  const unfinished = await reportSetup(project, shouldFix);
  const isReady = missing.length === 0 && unfinished === 0;
  console.log(isReady ? "\nready" : "\nnot ready: follow the MISS lines above");
  return isReady ? 0 : 1;
}

async function reportPacks(root: string): Promise<number> {
  const missing = await reportTools(root, requirementsFor(packIds));
  const usable = packIds.filter((pack) =>
    requirementsFor([pack]).every(({ name }) => !missing.includes(name)),
  );
  console.log(
    `\npacks you can use now: ${usable.join(", ") || "none, follow the MISS lines above"}`,
  );
  return usable.length > 0 ? 0 : 1;
}

async function reportTools(root: string, requirements: readonly Requirement[]): Promise<string[]> {
  const statuses = await Promise.all(
    requirements.map(async (requirement) => {
      const version = await installedVersion(root, requirement);
      const isCurrent =
        version !== undefined && Bun.semver.order(version, requirement.minimum) >= 0;
      return { requirement, version: version ?? "missing", isCurrent };
    }),
  );
  for (const { requirement, version, isCurrent } of statuses) {
    const { name, minimum, install } = requirement;
    console.log(
      isCurrent
        ? `ok    ${name} ${version}`
        : `MISS  ${name} ${version}, needs ${minimum}: ${install}`,
    );
  }
  return statuses.flatMap(({ requirement, isCurrent }) => (isCurrent ? [] : requirement.name));
}

async function installedVersion(
  root: string,
  { command }: Requirement,
): Promise<string | undefined> {
  const { exitCode, output } = await runCommand(command, {
    cwd: root,
    searchFirst: toolFolders(root),
  });
  return exitCode === 0 ? /\d+\.\d+\.\d+/.exec(output)?.[0] : undefined;
}

async function reportSetup(project: Project, shouldFix: boolean): Promise<number> {
  let unfinished = 0;
  for (const setup of setupFor(project)) {
    const isDone = (await setup.isDone()) || (shouldFix && (await runSetup(project, setup)));
    const command = setup.command.join(" ");
    console.log(
      isDone
        ? `ok    ${setup.name}`
        : `MISS  ${setup.name}: run \`forge doctor --fix\` (it runs ${command})`,
    );
    unfinished += isDone ? 0 : 1;
  }
  return unfinished;
}

async function runSetup({ root }: Project, { command, isDone }: Setup): Promise<boolean> {
  const result = await runCommand(command, { cwd: root, searchFirst: toolFolders(root) });
  if (result.exitCode !== 0) {
    console.error(result.output);
  }
  return isDone();
}

async function hasPinnedTools(toolbox: string): Promise<boolean> {
  const { devDependencies } = await readPackage(join(toolbox, "package.json"));
  const checks = Object.entries(devDependencies).map(async ([name, pinned]) => {
    const manifest = join(toolbox, "node_modules", name, "package.json");
    return existsSync(manifest) && (await readPackage(manifest)).version === pinned;
  });
  return (await Promise.all(checks)).every(Boolean);
}

async function readPackage(path: string): Promise<z.infer<typeof packageFile>> {
  return packageFile.parse(await Bun.file(path).json());
}

function setupFor({ root, config }: Project): Setup[] {
  const exists = (path: string) => (): boolean => existsSync(join(root, path));
  const hookInstalled = async (): Promise<boolean> => {
    const folder = (await git(root, "rev-parse", "--git-path", "hooks"))?.trim() ?? "";
    const hook = Bun.file(join(root, folder, "pre-commit"));
    return (await hook.exists()) && /lefthook|pre-commit/.test(await hook.text());
  };
  const toolbox: Setup = {
    name: "guardrail tools",
    isDone: () => hasPinnedTools(join(root, ".forge")),
    command: ["bun", "install", "--cwd", ".forge", "--frozen-lockfile"],
  };
  const lefthook: Setup = {
    name: "git hooks",
    isDone: hookInstalled,
    command: ["lefthook", "install"],
  };
  const byPack: Readonly<Record<PackId, readonly Setup[]>> = {
    "bun-ts": [
      {
        name: "project packages",
        isDone: exists("node_modules"),
        command: ["bun", "install", "--frozen-lockfile"],
      },
      lefthook,
    ],
    python: [
      { name: "project packages", isDone: exists(".venv"), command: ["uv", "sync", "--frozen"] },
      { name: "git hooks", isDone: hookInstalled, command: ["pre-commit", "install"] },
    ],
    rust: [lefthook],
  };
  return [toolbox, ...byPack[config.pack]];
}
