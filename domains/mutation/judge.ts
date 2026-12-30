import { type Change, domainOf, type Finding, type Project } from "../project/index.ts";
import type { KillMatrix, Mutant, TestCase } from "./matrix.ts";

const LISTED_MUTANTS = 5;

export interface Judgement {
  readonly findings: readonly Finding[];
  readonly summary: string;
}

export async function judgeMutation(
  project: Project,
  change: Change,
  matrix: KillMatrix,
): Promise<Judgement> {
  const killed = matrix.mutants.filter((mutant) => mutant.status === "killed").length;
  const mutated = new Set(matrix.mutants.map((mutant) => domainOf(project, mutant.file)));
  const tests = matrix.tests.filter((test) => mutated.has(domainOf(project, test.file)));
  return {
    findings: [
      ...judgeFiles(project, matrix.mutants),
      ...(await judgeLines(project, change, matrix.mutants)),
      ...(await judgeTests(project, change, { ...matrix, tests })),
    ],
    summary: `${killed} of ${matrix.mutants.length} mutants killed by ${matrix.tests.length} tests`,
  };
}

function judgeFiles(project: Project, mutants: readonly Mutant[]): Finding[] {
  const minimum = project.config.minimumMutationScore;
  const findings: Finding[] = [];
  for (const [file, all] of Map.groupBy(mutants, (mutant) => mutant.file)) {
    const alive = all.filter((mutant) => mutant.status !== "killed");
    const score = Math.floor((100 * (all.length - alive.length)) / all.length);
    const uncovered = alive.filter((mutant) => mutant.status === "uncovered");
    const reported = score < minimum ? alive : uncovered;
    if (reported.length > 0) {
      const examples = reported
        .slice(0, LISTED_MUTANTS)
        .map((mutant) => `line ${mutant.line}: ${mutant.change}`)
        .join("; ");
      findings.push({
        where: file,
        problem: `tests miss ${reported.length} of ${all.length} deliberate bugs (score ${score}, minimum ${minimum}; no line may go untested): ${examples}`,
        fix: "assert the behavior these lines produce in one test through the domain's entry file, or delete the lines nothing needs",
      });
    }
  }
  return findings;
}

async function judgeLines(
  project: Project,
  change: Change,
  mutants: readonly Mutant[],
): Promise<Finding[]> {
  const byFile = Map.groupBy(
    mutants.filter((mutant) => !mutant.isDetail),
    (mutant) => mutant.file,
  );
  const perFile = await Promise.all(
    [...byFile].map(async ([file, planted]) => {
      const isChanged = await change.changedLines(file);
      const code = project.read(file).split("\n");
      const unnoticed = [...Map.groupBy(planted, (mutant) => mutant.expression).values()]
        .filter((all) => all.every(({ status }) => status !== "killed"))
        .flat()
        .filter(({ line, lastLine }) =>
          Array.from({ length: lastLine - line + 1 }, (_, index) => line + index).some(isChanged),
        );
      return [...Map.groupBy(unnoticed, (mutant) => mutant.line)].map(([line, tried]) => ({
        where: `${file}:${line}`,
        problem: `no test notices when this changed code is wrong: ${code[line - 1]?.trim()} (tried ${tried.map((mutant) => mutant.change).join("; ")})`,
        fix: "assert the result this line decides, with an input that makes it matter, or delete the line",
      }));
    }),
  );
  return perFile.flat();
}

async function judgeTests(
  project: Project,
  change: Change,
  { mutants, tests }: KillMatrix,
): Promise<Finding[]> {
  const byDomain = Map.groupBy(tests, (test) => domainOf(project, test.file));
  const perDomain = await Promise.all(
    [...byDomain.values()].map((own) => judgeDomainTests(change, { mutants, tests: own })),
  );
  return perDomain.flat();
}

async function judgeDomainTests(change: Change, matrix: KillMatrix): Promise<Finding[]> {
  const killsOf = (test: TestCase): Set<Mutant> =>
    new Set(matrix.mutants.filter((mutant) => mutant.killedBy.includes(test.id)));
  const changedFiles = new Set(change.files);
  const touched = matrix.tests.filter((test) => changedFiles.has(test.file));
  const isNew = await findNewTests(change, touched);
  const caught = new Set(
    matrix.tests
      .filter((test) => !changedFiles.has(test.file))
      .flatMap((test) => [...killsOf(test)]),
  );
  const findings: Finding[] = [];
  for (const test of [...touched.filter((known) => !isNew(known)), ...touched.filter(isNew)]) {
    const own = killsOf(test);
    if (own.isSubsetOf(caught)) {
      findings.push(describeIdleTest(test, own.size));
    }
    for (const mutant of own) {
      caught.add(mutant);
    }
  }
  return findings;
}

function describeIdleTest({ file, declaration }: TestCase, kills: number): Finding {
  return {
    where: file,
    problem:
      kills === 0
        ? `this test catches no deliberate bug: ${declaration}`
        : `this test catches only bugs other tests already catch: ${declaration}`,
    fix: "delete it, or assert a behavior that no other test covers (.forge/handbook/tests-earn-their-place.md)",
  };
}

async function findNewTests(
  change: Change,
  tests: readonly TestCase[],
): Promise<(test: TestCase) => boolean> {
  const before = new Map<string, string>();
  for (const file of new Set(tests.map((test) => test.file))) {
    before.set(file, (await change.readBase(file)) ?? "");
  }
  return (test) => !(before.get(test.file) ?? "").includes(test.declaration);
}
