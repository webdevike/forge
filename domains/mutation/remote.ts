import { createHash } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, relative } from "node:path";
import { $ } from "bun";
import { z } from "zod";
import type { PackId, Project } from "../project/index.ts";
import { git, gitLines, runCommand } from "../shell/index.ts";
import { type KillMatrix, killMatrix } from "./matrix.ts";

const SETTINGS_FILE = ".config/forge/machine.json";
const DEFAULT_SCRATCH = ".cache/forge/mutation";
const PROJECT_ENGINE = ".forge/forge.js";
const HASH_LENGTH = 8;
const SSH = [
  "ssh",
  ...["-o", "BatchMode=yes"],
  ...["-o", "ConnectTimeout=10"],
  ...["-o", "ServerAliveInterval=15"],
] as const;
const PREPARE: Readonly<Record<PackId, string>> = {
  "bun-ts": "",
  python: "uv sync --frozen --quiet && ",
  rust: "",
};

const machineSettings = z.strictObject({
  mutationHost: z.string().min(1),
  scratch: z.string().min(1).default(DEFAULT_SCRATCH),
});

export interface MutationHost {
  readonly address: string;
  readonly scratch: string;
}

export async function findMutationHost(): Promise<MutationHost | undefined> {
  const path = join(Bun.env.HOME ?? homedir(), SETTINGS_FILE);
  const settings = existsSync(path) ? await readSettings(path) : undefined;
  const address = Bun.env.FORGE_MUTATION_HOST ?? settings?.mutationHost ?? "";
  return address === ""
    ? undefined
    : { address, scratch: (settings?.scratch ?? DEFAULT_SCRATCH).replace(/^~\//, "") };
}

export async function runOnHost(
  { address, scratch }: MutationHost,
  project: Project,
  domains: readonly string[],
  engine: string,
): Promise<KillMatrix> {
  const { root, config } = project;
  const top = (await git(root, "rev-parse", "--show-toplevel"))?.trim() ?? root;
  const folder = (await git(root, "rev-parse", "--show-prefix"))?.trim() ?? "";
  const hash = createHash("sha256").update(root).digest("hex").slice(0, HASH_LENGTH);
  const copy = `${scratch}/${config.name.replace(/[^\w.-]+/g, "-")}-${hash}`;
  await sendRepository(root, top, address, copy);
  const enginePath = relative(join(top, folder), realpathSync(engine));
  const isInside = !relative(top, realpathSync(engine)).startsWith("..");
  const command = [
    `cd ${$.escape(`${copy}/${folder}`)} && ${PREPARE[config.pack]}bun`,
    $.escape(isInside ? enginePath : PROJECT_ENGINE),
    `mutation-matrix --domains ${$.escape(domains.join(","))}`,
  ].join(" ");
  const inTurn = `lockf -k ${$.escape(`${scratch}/lock`)} sh -c ${$.escape(command)}`;
  const { exitCode, stdout, output } = await runCommand([...SSH, address, inTurn], { cwd: root });
  if (exitCode !== 0) {
    throw new Error(`mutation did not finish on ${address}:\n${output}`);
  }
  return killMatrix.parse(JSON.parse(stdout));
}

async function readSettings(path: string): Promise<z.infer<typeof machineSettings>> {
  const parsed = machineSettings.safeParse(await Bun.file(path).json());
  if (!parsed.success) {
    throw new Error(`${path} is not valid:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

async function sendRepository(
  root: string,
  top: string,
  address: string,
  copy: string,
): Promise<void> {
  const target = $.escape(copy);
  const prepare = `mkdir -p ${target} && git init --quiet ${target} && rsync`;
  const ignored = await gitLines(
    top,
    ...["ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory"],
  );
  const excluded = ignored
    .filter((path) => basename(path) !== "node_modules")
    .map((path) => `--exclude=/${path.replace(/[\\*?[]/g, "\\$&")}`);
  await send(root, address, [
    ...["--delete", "--exclude=.git", "--exclude=.forge/.tmp/", ...excluded],
    ...["--rsync-path", prepare, `${top}/`, `${address}:${copy}/`],
  ]);
  const index = await git(root, "rev-parse", "--path-format=absolute", "--git-path", "index");
  if (index !== undefined && existsSync(index.trim())) {
    await send(root, address, [index.trim(), `${address}:${copy}/.git/index`]);
  }
}

async function send(root: string, address: string, words: readonly string[]): Promise<void> {
  const command = ["rsync", "--archive", "--rsh", SSH.join(" "), ...words] as const;
  const { exitCode, output } = await runCommand(command, { cwd: root });
  if (exitCode !== 0) {
    throw new Error(`could not copy the project to ${address}:\n${output}`);
  }
}
