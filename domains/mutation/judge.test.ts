import { expect, test } from "bun:test";
import { loadProject, resolveChange } from "../project/index.ts";
import { createSample } from "../sample/index.ts";
import { judgeMutation, type KillMatrix, type Mutant } from "./index.ts";

const CODE = "domains/a/index.ts";
const TESTS = "domains/a/index.test.ts";

const mutant = (line: number, status: Mutant["status"], ...killedBy: string[]): Mutant => ({
  file: CODE,
  line,
  lastLine: line,
  change: "x",
  expression: `${line}`,
  isDetail: false,
  status,
  killedBy,
});

const testCase = (id: string) => ({ id, file: TESTS, declaration: `test("${id}"` });

async function problemsOf(matrix: Omit<KillMatrix, "tests">, newTest: string): Promise<string[]> {
  using sample = await createSample({ [CODE]: "a\nb\n", [TESTS]: 'test("old"' });
  await sample.commit();
  sample.write({ [CODE]: "a\nb\nc\n", [TESTS]: `test("${newTest}"\ntest("old"` });
  const project = await loadProject(sample.root);
  const tests = [testCase(newTest), testCase("old")];
  const { findings } = await judgeMutation(project, await resolveChange(project), {
    ...matrix,
    tests,
  });
  return findings.map(({ problem }) => problem);
}

test("blames the new test, not the old one it repeats", async () => {
  const mutants = [mutant(1, "killed", "old", "again"), mutant(2, "killed", "old")];
  expect(await problemsOf({ mutants }, "again")).toEqual([
    'this test catches only bugs other tests already catch: test("again"',
  ]);
});

test("reports an untested line even when the file scores well", async () => {
  const killed = Array.from({ length: 9 }, (_, index) => mutant(index, "killed", "old"));
  const mutants = [...killed, mutant(10, "killed", "new"), mutant(42, "uncovered")];
  expect(await problemsOf({ mutants }, "new")).toEqual([expect.stringContaining("line 42")]);
});

test("reports a changed line that every planted bug survives, whatever the file scores", async () => {
  const killed = Array.from({ length: 9 }, () => mutant(2, "killed", "new"));
  expect(
    await problemsOf(
      { mutants: [...killed, mutant(3, "survived"), mutant(1, "killed", "old")] },
      "new",
    ),
  ).toEqual([expect.stringContaining("no test notices when this changed code is wrong")]);
});
