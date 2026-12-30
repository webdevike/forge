import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type PackId, packIds } from "../project/index.ts";
import { runCommand } from "../shell/index.ts";
import { doctor } from "./doctor.ts";

export interface NewProject {
  readonly cwd: string;
  readonly pack: string | undefined;
  readonly name: string | undefined;
  readonly owner: string | undefined;
}

const VALID_NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const FORGE_ROOT = new URL("../../", import.meta.url);
const NAME_TOKEN = "__name__";
const MODULE_TOKEN = "__module__";

export async function createProject(request: NewProject): Promise<number> {
  const pack = packIds.find((id) => id === request.pack);
  if (pack === undefined) {
    throw new Error(`pick a pack: ${packIds.join(", ")}`);
  }
  const name = request.name ?? "";
  if (!VALID_NAME.test(name)) {
    throw new Error(
      "name the project in lower-case words joined by dashes, for example price-tracker",
    );
  }
  const forgeRoot = fileURLToPath(FORGE_ROOT);
  if (!existsSync(join(forgeRoot, "packs", pack))) {
    throw new Error("`forge new` runs from the Forge repository, not from a project's own copy");
  }
  const root = join(request.cwd, name);
  if (existsSync(root)) {
    throw new Error(`${root} already exists`);
  }
  await copyPack(forgeRoot, pack, root, name);
  if (request.owner !== undefined) {
    writeFileSync(join(root, ".github", "CODEOWNERS"), renderOwners(request.owner));
  }
  await runCommand(["git", "init", "--quiet", "--initial-branch", "main"], { cwd: root });
  if (pack === "python") {
    await runCommand(["uv", "lock"], { cwd: root });
  }
  const exitCode = await doctor(root, true);
  await runCommand(["git", "add", "--all"], { cwd: root });
  const commit = await runCommand(
    [
      "git",
      "commit",
      "--quiet",
      "--no-verify",
      "--message",
      `chore: start from the forge ${pack} pack`,
    ],
    { cwd: root },
  );
  console.log(
    commit.exitCode === 0
      ? `\ncreated ${name}; add your first domain (AGENTS.md), then run forge check`
      : `\ncreated ${name} without a first commit; commit it before adding code:\n${commit.output}`,
  );
  if (request.owner === undefined) {
    console.log(
      "no --owner given, so .github/CODEOWNERS is not written and nobody is asked to approve guardrail changes",
    );
  }
  return exitCode;
}

async function copyPack(
  forgeRoot: string,
  pack: PackId,
  root: string,
  name: string,
): Promise<void> {
  cpSync(join(forgeRoot, "packs", pack, "template"), root, { recursive: true });
  cpSync(join(forgeRoot, "HANDBOOK.md"), join(root, ".forge", "HANDBOOK.md"));
  cpSync(join(forgeRoot, "handbook"), join(root, ".forge", "handbook"), { recursive: true });
  fillTokens(root, name);
  const engine = await Bun.build({
    entrypoints: [join(forgeRoot, "domains", "cli", "main.ts")],
    target: "bun",
    external: ["web-tree-sitter"],
  });
  const [bundle] = engine.outputs;
  if (bundle === undefined) {
    throw new Error("could not bundle the check engine");
  }
  mkdirSync(join(root, ".forge"), { recursive: true });
  await Bun.write(join(root, ".forge", "forge.js"), bundle);
}

function fillTokens(folder: string, name: string): void {
  const fill = (text: string): string =>
    text.replaceAll(NAME_TOKEN, name).replaceAll(MODULE_TOKEN, name.replaceAll("-", "_"));
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, fill(entry.name));
    renameSync(join(folder, entry.name), path);
    if (entry.isDirectory()) {
      fillTokens(path, name);
    } else {
      const text = readFileSync(path, "utf8");
      const filled = fill(text);
      if (filled !== text) {
        writeFileSync(path, filled);
      }
    }
  }
}

function renderOwners(owner: string): string {
  const guarded = [
    "/.forge/",
    "/.github/",
    "/acceptance/",
    "AGENTS.md",
    "CLAUDE.md",
    ".git*",
    "*.toml",
    "*.json",
    "*.yml",
    "*.yaml",
  ];
  return `${guarded.map((path) => `${path} ${owner}`).join("\n")}\n`;
}
