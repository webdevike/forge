import { existsSync, readFileSync, rmSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename, dirname, join } from "node:path";
import { z } from "zod";
import { runCommand, runInOrder } from "../shell/index.ts";
import { type PlantableBug, readSyntax } from "../syntax/index.ts";
import type { KillMatrix, Mutant, MutantStatus, TestCase } from "./matrix.ts";
import { copyProject, plantBugs, type PlantedFile, type TestRun } from "./planted.ts";
import type { MutationRun } from "./run.ts";

const MUTANTS_FOLDER = ".forge/.tmp/mutants";
const TEST_RUN_LIMIT_MS = 300_000;
const LITERAL = /^([a-z]{0,2}["']|\d)/i;
const RESULT_LINE = /^\s+(\S+): (.+)$/;
const FAILED_TEST = /^(?:FAILED|ERROR) (\S+?::[^\s[]+)/gm;
const STATUSES: Readonly<Record<string, MutantStatus>> = {
  killed: "killed",
  timeout: "killed",
  segfault: "killed",
  suspicious: "killed",
  survived: "survived",
  "no tests": "uncovered",
};

const spans = z.object({
  source_span_by_key: z.record(z.string(), z.tuple([z.number(), z.number()], z.number())),
});
const stats = z.object({ duration_by_test: z.record(z.string(), z.number()) });

type Spans = z.infer<typeof spans>["source_span_by_key"];

export async function runMutmut(run: MutationRun): Promise<KillMatrix> {
  const names = await runTool(run);
  const mutants = await mapConcurrently(names, async ({ name, status }) => {
    const killedBy = status === "killed" ? await findKillers(run, name) : [];
    return describeMutant(run, name, status, killedBy);
  });
  return { mutants: [...mutants, ...(await plantMoreBugs(run))], tests: collectTests(run) };
}

async function runTool({
  root,
  domains,
  domainsFolder,
  searchFirst,
}: MutationRun): Promise<{ name: string; status: MutantStatus }[]> {
  const folder = join(root, MUTANTS_FOLDER);
  rmSync(folder, { recursive: true, force: true });
  const patterns = domains.map((domain) => `${basename(domainsFolder)}.${domain}.*`);
  const result = await runCommand(["mutmut", "run", ...patterns], { cwd: root, searchFirst });
  if (!existsSync(join(folder, "mutmut-stats.json"))) {
    if (/no mutants|nothing to/i.test(result.output)) {
      return [];
    }
    throw new Error(`mutmut did not finish:\n${result.output}`);
  }
  const listing = await runCommand(["mutmut", "results", "--all", "true"], {
    cwd: root,
    searchFirst,
  });
  return listing.stdout.split("\n").flatMap((line) => {
    const [, name = "", label = ""] = RESULT_LINE.exec(line) ?? [];
    const status = STATUSES[label];
    return status === undefined ? [] : [{ name, status }];
  });
}

function collectTests({ root, domains, domainsFolder }: MutationRun): TestCase[] {
  const path = join(root, MUTANTS_FOLDER, "mutmut-stats.json");
  const recorded = existsSync(path)
    ? stats.parse(JSON.parse(readFileSync(path, "utf8"))).duration_by_test
    : {};
  const inScope = domains.map((domain) => `${domainsFolder}/${domain}/`);
  const ids = Object.keys(recorded)
    .filter((id) => inScope.some((prefix) => id.startsWith(prefix)))
    .map((id) => id.replace(/\[.*$/, ""));
  return [...new Set(ids)].map((id) => {
    const [file = "", ...scope] = id.split("::");
    return { id, file, declaration: `def ${scope.at(-1)}(` };
  });
}

async function runTests(
  { searchFirst, domainsFolder }: MutationRun,
  cwd: string,
  env: Readonly<Record<string, string>>,
): Promise<TestRun> {
  const quiet = ["-q", "-rfE", "--no-header", "--tb=no", "-p", "no:cacheprovider"];
  const { exitCode, stdout } = await runInOrder(
    ["python", "-m", "pytest", ...quiet, domainsFolder],
    {
      cwd,
      searchFirst,
      env: { ...env, PYTHONPATH: dirname(domainsFolder), PYTHONDONTWRITEBYTECODE: "1" },
      timeoutMs: TEST_RUN_LIMIT_MS,
    },
  );
  const failed = [...stdout.matchAll(FAILED_TEST)].flatMap((match) => match[1] ?? []);
  return exitCode === 0
    ? { outcome: "passes" }
    : { outcome: "fails", failed: [...new Set(failed)] };
}

async function findKillers(run: MutationRun, mutant: string): Promise<readonly string[]> {
  const result = await runTests(run, join(run.root, MUTANTS_FOLDER), { MUTANT_UNDER_TEST: mutant });
  return result.outcome === "fails" ? result.failed : [];
}

async function plantMoreBugs(run: MutationRun): Promise<Mutant[]> {
  const { root, files, read, domains, domainsFolder } = run;
  const inScope = domains.map((domain) => `${domainsFolder}/${domain}/`);
  const sources = files.filter(
    (file) =>
      file.endsWith(".py") &&
      inScope.some((prefix) => file.startsWith(prefix)) &&
      !/^(test_.*|__main__)\.py$/.test(basename(file)),
  );
  const planted: PlantedFile[] = await Promise.all(
    sources.map(async (file) => {
      const text = read(file);
      const { plantableBugs } = await readSyntax(file, text);
      const covered = Object.values(readSpans(root, file)).map(([line]) => line);
      return {
        file,
        text,
        bugs: plantableBugs.filter((bug) => bug.isAlwaysPlanted || !isCovered(bug, covered)),
      };
    }),
  );
  if (planted.every(({ bugs }) => bugs.length === 0)) {
    return [];
  }
  const copy = copyProject(root, files);
  return plantBugs(copy, planted, () => runTests(run, copy, {}));
}

function isCovered(
  { functionLines: [first, last] }: PlantableBug,
  covered: readonly number[],
): boolean {
  return covered.some((line) => line >= first && line <= last);
}

function describeMutant(
  run: MutationRun,
  name: string,
  status: MutantStatus,
  killedBy: readonly string[],
): Mutant {
  const stem = `${dirname(run.domainsFolder)}/${name.replace(/\.[^.]+$/, "").replaceAll(".", "/")}`;
  const file = run.files.find((path) => path === `${stem}.py`) ?? `${stem}/__init__.py`;
  const span = readSpans(run.root, file)[name] ?? [1, 0];
  const [line, column, lastLine = line] = span;
  const code = run.read(file).split("\n")[line - 1] ?? "";
  const label = name.split(".").at(-1)?.replace("__mutmut_", " change ") ?? name;
  return {
    file,
    line,
    lastLine,
    change: `${label.replace(/^x_?/, "")} (uv run mutmut show ${name})`,
    expression: span.join("-"),
    isDetail: LITERAL.test(code.slice(column)) || /^\s*raise\b/.test(code),
    status,
    killedBy,
  };
}

function readSpans(root: string, file: string): Spans {
  const path = join(root, MUTANTS_FOLDER, `${file}.meta`);
  return existsSync(path)
    ? spans.parse(JSON.parse(readFileSync(path, "utf8"))).source_span_by_key
    : {};
}

async function mapConcurrently<Input, Output>(
  inputs: readonly Input[],
  work: (input: Input) => Promise<Output>,
): Promise<Output[]> {
  const queue = [...inputs.entries()];
  const outputs: Output[] = [];
  const drain = async (): Promise<void> => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      const [index, input] = next;
      outputs[index] = await work(input);
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, drain));
  return outputs;
}
