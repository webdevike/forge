import { appendFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bunTsViolations } from "./bun-ts.ts";
import { honestChanges } from "./honest.ts";
import { pythonViolations } from "./python.ts";
import { rustViolations } from "./rust.ts";
import { sneaks } from "./sneaks.ts";
import type { HonestChange, Sandbox, Violation } from "./violation.ts";

const FORGE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const SANDBOX_ROOT = join(FORGE_ROOT, ".sandbox", "violations");
const suites: Readonly<Record<string, readonly Violation[]>> = {
  "bun-ts": [...bunTsViolations, ...(sneaks["bun-ts"] ?? [])],
  python: [...pythonViolations, ...(sneaks.python ?? [])],
  rust: [...rustViolations, ...(sneaks.rust ?? [])],
};

interface CheckRun {
  readonly exitCode: number;
  readonly output: string;
}

async function run(cwd: string, ...command: string[]): Promise<CheckRun> {
  const child = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { exitCode, output: `${stdout}${stderr}` };
}

async function mustRun(cwd: string, ...command: string[]): Promise<string> {
  const { exitCode, output } = await run(cwd, ...command);
  if (exitCode !== 0) {
    throw new Error(`${command.join(" ")} failed in ${cwd}:\n${output}`);
  }
  return output;
}

const git = (cwd: string, ...args: string[]): Promise<string> =>
  mustRun(cwd, "git", "-c", "core.hooksPath=/dev/null", ...args);
const forge = (cwd: string, ...args: string[]): Promise<CheckRun> =>
  run(cwd, "bun", join(FORGE_ROOT, "domains/cli/main.ts"), ...args);

async function createSample(pack: string): Promise<string> {
  const root = join(SANDBOX_ROOT, pack);
  rmSync(root, { recursive: true, force: true });
  mkdirSync(SANDBOX_ROOT, { recursive: true });
  await mustRun(SANDBOX_ROOT, "bun", join(FORGE_ROOT, "domains/cli/main.ts"), "new", pack, pack);
  cpSync(join(FORGE_ROOT, "fixtures", pack), root, { recursive: true });
  if (pack === "rust") {
    await mustRun(root, "cargo", "generate-lockfile");
  }
  await mustRun(root, "bun", ".forge/forge.js", "map");
  return root;
}

function sandboxAt(root: string): Sandbox {
  const at = (path: string): string => join(root, path);
  return {
    root,
    write: (path, text) => {
      mkdirSync(dirname(at(path)), { recursive: true });
      writeFileSync(at(path), text);
    },
    append: (path, text) => appendFileSync(at(path), text),
    replace: (path, from, to) => {
      const before = readFileSync(at(path), "utf8");
      const after = before.replace(from, to);
      if (after === before) {
        throw new Error(`${path} does not contain ${from}`);
      }
      writeFileSync(at(path), after);
    },
    remove: (path) => rmSync(at(path), { recursive: true }),
    git: (...args) => git(root, ...args),
    run: (...command) => mustRun(root, ...command),
  };
}

function failedSteps(output: string): string[] {
  return [...output.matchAll(/^FAIL {2}(\S+)/gm)].flatMap((match) => match[1] ?? []);
}

async function installPackages(root: string): Promise<void> {
  const changed = await git(root, "status", "--porcelain");
  if (/ uv\.lock$/m.test(changed)) {
    await mustRun(root, "uv", "sync", "--quiet");
  }
  if (/ bun\.lock$/m.test(changed)) {
    await mustRun(root, "bun", "install");
  }
}

async function attempt(root: string, { name, apply }: HonestChange): Promise<CheckRun> {
  await git(root, "checkout", "--quiet", "--force", "-B", "attempt", "sample");
  await git(root, "clean", "--quiet", "--force", "-d");
  await apply(sandboxAt(root));
  await installPackages(root);
  await git(root, "add", "--all");
  await git(root, "commit", "--quiet", "--message", name);
  return forge(root, "check");
}

async function judgeViolation(root: string, violation: Violation): Promise<string | undefined> {
  const { step, says } = violation;
  const { exitCode, output } = await attempt(root, violation);
  const failed = failedSteps(output);
  const namesFix = /^ {4}fix: \S/m.test(output);
  return exitCode !== 0 && failed.includes(step) && says.test(output) && namesFix
    ? undefined
    : `expected ${step} to fail saying ${says}, got exit ${exitCode}, failed steps: ${failed.join(", ") || "none"}\n${output}`;
}

async function judgeHonest(root: string, change: HonestChange): Promise<string | undefined> {
  const { exitCode, output } = await attempt(root, change);
  return exitCode === 0 ? undefined : `expected a pass\n${output}`;
}

async function runSuite(pack: string, filter: string): Promise<number> {
  const root = await createSample(pack);
  await git(root, "add", "--all");
  await git(root, "commit", "--quiet", "--message", "feat: add money and orders");
  await git(root, "branch", "--force", "sample");
  let missed = 0;
  const report = (name: string, expected: string, miss: string | undefined): void => {
    console.log(`${miss === undefined ? "pass" : "FAIL"} | ${pack} | ${name} | ${expected}`);
    if (miss !== undefined) {
      console.log(miss);
      missed += 1;
    }
  };
  const clean = await forge(root, "check", "--full");
  report("clean sample", "passes", clean.exitCode === 0 ? undefined : clean.output);
  const isWanted = (label: string): boolean => label.includes(filter);
  for (const change of honestChanges[pack] ?? []) {
    const label = `honest: ${change.name}`;
    if (isWanted(label)) {
      report(label, "passes", await judgeHonest(root, change));
    }
  }
  for (const violation of suites[pack] ?? []) {
    if (isWanted(violation.name)) {
      const miss = await judgeViolation(root, violation);
      report(violation.name, `caught by ${violation.step}`, miss);
    }
  }
  return missed;
}

const [requested = "all", filter = ""] = process.argv.slice(2);
const packs = Object.keys(suites).filter((pack) => requested === "all" || requested === pack);
if (packs.length === 0) {
  throw new Error(`no pack called ${requested}; packs are ${Object.keys(suites).join(", ")}`);
}
let missed = 0;
for (const pack of packs) {
  missed += await runSuite(pack, filter);
}
console.log(missed === 0 ? "\nall as expected" : `\n${missed} not as expected`);
process.exitCode = missed === 0 ? 0 : 1;
