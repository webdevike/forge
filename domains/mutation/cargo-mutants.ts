import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { isTestFile } from "../project/index.ts";
import { runCommand, runInOrder } from "../shell/index.ts";
import { readSyntax } from "../syntax/index.ts";
import type { KillMatrix, Mutant, MutantStatus, TestCase } from "./matrix.ts";
import { copyProject, plantBugs, type PlantedFile, type TestRun } from "./planted.ts";
import type { MutationRun } from "./run.ts";

const OUTPUT_FOLDER = ".forge/.tmp";
const TEST_RUN_LIMIT_MS = 300_000;
const TEST_BINARY =
  /^\s+Running `?\S*[\\/]build[\\/]([^\\/]+)[\\/][0-9a-f]+[\\/]out[\\/]([\w-]+)-[0-9a-f]+(?:\.exe)?`?/;
const TEST_RESULT = /^test (\S+)(?: - should panic)? \.\.\. (ok|FAILED)$/;
const STATUSES: Readonly<Record<string, MutantStatus>> = {
  CaughtMutant: "killed",
  Timeout: "killed",
  MissedMutant: "survived",
};

const cargoReport = z.object({
  outcomes: z.array(
    z.object({
      scenario: z.union([
        z.literal("Baseline"),
        z.object({
          Mutant: z.object({
            name: z.string(),
            file: z.string(),
            span: z.object({
              start: z.object({ line: z.number(), column: z.number() }),
              end: z.object({ line: z.number(), column: z.number() }),
            }),
          }),
        }),
      ]),
      summary: z.string(),
      log_path: z.string(),
    }),
  ),
});

type Outcome = z.infer<typeof cargoReport>["outcomes"][number];

interface TestResult {
  readonly id: string;
  readonly crate: string;
  readonly target: string;
  readonly name: string;
  readonly failed: boolean;
}

export async function runCargoMutants(run: MutationRun): Promise<KillMatrix> {
  const outcomes = await runTool(run);
  const readLog = (outcome: Outcome): TestResult[] =>
    parseLog(readFileSync(join(run.root, OUTPUT_FOLDER, "mutants.out", outcome.log_path), "utf8"));
  const mutants = outcomes.flatMap((outcome) => describeMutant(outcome, readLog));
  const planted = await plantMoreBugs(run);
  const built = await Promise.all([...mutants, ...planted.mutants].map((it) => isBuilt(run, it)));
  return {
    mutants: [...mutants, ...planted.mutants].filter((_, index) => built[index]),
    tests: planted.tests.map((test) => describeTest(run, test)),
  };
}

async function isBuilt({ read }: MutationRun, { file, line }: Mutant): Promise<boolean> {
  const { unbuiltLines } = await readSyntax(file, read(file));
  return !unbuiltLines.some(([first, last]) => line >= first && line <= last);
}

async function runTool({ root, domains, searchFirst }: MutationRun): Promise<Outcome[]> {
  rmSync(join(root, OUTPUT_FOLDER, "mutants.out"), { recursive: true, force: true });
  const files = domains.flatMap((domain) => ["-f", `domains/${domain}/src/**`]);
  const scope = [...files, "-e", "domains/*/src/main.rs"];
  const output = ["--no-shuffle", "--output", OUTPUT_FOLDER, "--all-features"];
  const result = await runCommand(
    ["cargo", "mutants", ...output, ...scope, "--", "--no-fail-fast"],
    { cwd: root, searchFirst },
  );
  const report = join(root, OUTPUT_FOLDER, "mutants.out", "outcomes.json");
  if (/No mutants found/.test(result.output)) {
    return [];
  }
  if (!existsSync(report)) {
    throw new Error(`cargo mutants did not finish:\n${result.output}`);
  }
  const { outcomes } = cargoReport.parse(JSON.parse(readFileSync(report, "utf8")));
  const baseline = outcomes.find(({ scenario }) => scenario === "Baseline");
  if (baseline !== undefined && baseline.summary !== "Success") {
    throw new Error(`the tests fail before any mutation:\n${result.output}`);
  }
  return outcomes;
}

function describeMutant(
  outcome: Outcome,
  readLog: (outcome: Outcome) => readonly TestResult[],
): Mutant[] {
  const status = STATUSES[outcome.summary];
  if (outcome.scenario === "Baseline" || status === undefined) {
    return [];
  }
  const { file, name, span } = outcome.scenario.Mutant;
  return [
    {
      file,
      line: span.start.line,
      lastLine: span.end.line,
      change: name.replace(/^\S+: /, ""),
      expression: JSON.stringify(span),
      isDetail: false,
      status,
      killedBy: readLog(outcome).flatMap((test) => (test.failed ? test.id : [])),
    },
  ];
}

async function plantMoreBugs({
  root,
  files,
  read,
  domains,
  searchFirst,
}: MutationRun): Promise<{ mutants: Mutant[]; tests: TestResult[] }> {
  const copy = copyProject(root, files);
  const testDomain = async (domain: string): Promise<[number, TestResult[]]> => {
    const test = ["cargo", "test", "--verbose", "--package", domain, "--all-features"] as const;
    const { exitCode, output } = await runInOrder([...test, "--no-fail-fast"], {
      cwd: copy,
      searchFirst,
      env: { RUSTFLAGS: "--cap-lints=allow" },
      timeoutMs: TEST_RUN_LIMIT_MS,
    });
    return [exitCode, parseLog(output)];
  };
  const tests: TestResult[] = [];
  const mutants: Mutant[] = [];
  for (const domain of domains) {
    const [exitCode, results] = await testDomain(domain);
    if (exitCode !== 0) {
      throw new Error(`the tests of ${domain} fail in a clean copy of the project`);
    }
    tests.push(...results);
    const planted = await findBugs(files, read, domain);
    mutants.push(
      ...(await plantBugs(copy, planted, async () => describeRun(await testDomain(domain)))),
    );
  }
  return { mutants, tests };
}

function findBugs(
  files: readonly string[],
  read: (path: string) => string,
  domain: string,
): Promise<PlantedFile[]> {
  const sources = files.filter(
    (file) =>
      file.startsWith(`domains/${domain}/src/`) &&
      file.endsWith(".rs") &&
      !isTestFile("rust", file) &&
      file !== `domains/${domain}/src/main.rs`,
  );
  return Promise.all(
    sources.map(async (file) => {
      const text = read(file);
      return { file, text, bugs: (await readSyntax(file, text)).plantableBugs };
    }),
  );
}

function describeRun([exitCode, results]: [number, readonly TestResult[]]): TestRun {
  if (exitCode === 0) {
    return { outcome: "passes" };
  }
  return results.length === 0
    ? { outcome: "does not build" }
    : { outcome: "fails", failed: results.flatMap((test) => (test.failed ? test.id : [])) };
}

function parseLog(log: string): TestResult[] {
  const results: TestResult[] = [];
  let crate = "";
  let target = "";
  for (const line of log.split(/\r?\n/)) {
    [, crate = "", target = ""] = TEST_BINARY.exec(line) ?? ["", crate, target];
    const [, name, outcome] = TEST_RESULT.exec(line) ?? [];
    if (name !== undefined) {
      results.push({
        id: `${crate} ${target} ${name}`,
        crate,
        target,
        name,
        failed: outcome === "FAILED",
      });
    }
  }
  return results;
}

function describeTest(
  { files, read }: MutationRun,
  { id, crate, target, name }: TestResult,
): TestCase {
  const declaration = `fn ${name.split("::").at(-1)}(`;
  const own = files.filter((path) => path.startsWith(`domains/${crate}/`) && path.endsWith(".rs"));
  const file = [`domains/${crate}/tests/${target}.rs`, ...own].find(
    (path) => own.includes(path) && read(path).includes(declaration),
  );
  if (file === undefined) {
    throw new Error(`cannot find the test ${name} of crate ${crate}; declare it with a plain fn`);
  }
  return { id, file, declaration };
}
