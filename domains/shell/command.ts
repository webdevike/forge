import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

export interface CommandOptions {
  readonly cwd: string;
  readonly searchFirst?: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
}

export interface CommandResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly output: string;
}

const MISSING_PROGRAM_EXIT_CODE = 127;
const SET_BY_GIT_HOOKS = {
  GIT_DIR: undefined,
  GIT_WORK_TREE: undefined,
  GIT_COMMON_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_PREFIX: undefined,
};

export async function runCommand(
  command: readonly [string, ...string[]],
  options: CommandOptions,
): Promise<CommandResult> {
  const child = start(command, options, "pipe");
  if (child === undefined) {
    return reportMissing(command);
  }
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const output = Bun.stripANSI(`${stdout}\n${stderr}`).trim();
  return { exitCode, stdout: Bun.stripANSI(stdout), output };
}

export async function runInOrder(
  command: readonly [string, ...string[]],
  options: CommandOptions & { readonly timeoutMs: number },
): Promise<CommandResult> {
  const folder = mkdtempSync(join(tmpdir(), "forge-output-"));
  const path = join(folder, "output.txt");
  const file = openSync(path, "a");
  const child = start(command, options, file);
  if (child === undefined) {
    return reportMissing(command);
  }
  const timer = setTimeout(() => stopTree(child.pid), options.timeoutMs);
  const exitCode = await child.exited;
  clearTimeout(timer);
  closeSync(file);
  const output = Bun.stripANSI(readFileSync(path, "utf8"));
  rmSync(folder, { recursive: true, force: true });
  return { exitCode, stdout: output, output };
}

function start<Sink extends "pipe" | number>(
  [program, ...args]: readonly [string, ...string[]],
  options: CommandOptions,
  sink: Sink,
): Bun.Subprocess<"ignore", Sink, Sink> | undefined {
  const searchPath = [...(options.searchFirst ?? []), process.env.PATH ?? ""].join(delimiter);
  const executable = Bun.which(program, { PATH: searchPath, cwd: options.cwd });
  if (executable === null) {
    return undefined;
  }
  const colorless = { NO_COLOR: "1", FORCE_COLOR: undefined };
  const env = { ...process.env, ...SET_BY_GIT_HOOKS, ...colorless, ...options.env };
  return Bun.spawn([executable, ...args], {
    cwd: options.cwd,
    env: { ...env, PATH: searchPath },
    detached: typeof sink === "number",
    stdin: "ignore",
    stdout: sink,
    stderr: sink,
  });
}

function reportMissing([program]: readonly [string, ...string[]]): CommandResult {
  const output = `${program} is not installed; run \`forge doctor\``;
  return { exitCode: MISSING_PROGRAM_EXIT_CODE, stdout: "", output };
}

function stopTree(pid: number): void {
  process.kill(-pid, "SIGKILL");
}
