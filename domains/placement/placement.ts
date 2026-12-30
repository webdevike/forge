import { type Finding, isTestFile, type Project } from "../project/index.ts";
import { gitLines } from "../shell/index.ts";
import { readSyntax } from "../syntax/index.ts";
import { checkDomain } from "./domain.ts";
import { checkFile } from "./file.ts";
import { checkPythonTests } from "./python-tests.ts";
import { checkRustModules } from "./rust-modules.ts";

const TOOLBOX = ".forge/";
const TEST_LIBRARY = /^(bun:test|vitest|@effect\/vitest)(\/|$)/;
const BARE_VITEST = /^vitest(\/|$)/;

async function checkTestImports(project: Project): Promise<Finding[]> {
  const sources = project.files.filter((file) => /\.tsx?$/.test(file) && !file.startsWith(TOOLBOX));
  const perFile = await Promise.all(
    sources.map(async (file) => {
      const isTest = isTestFile("bun-ts", file);
      const refused = isTest ? BARE_VITEST : TEST_LIBRARY;
      const advice = isTest
        ? {
            problem: "tests written for plain Vitest",
            fix: "import from bun:test, or from @effect/vitest when the test runs an Effect",
          }
        : {
            problem: "product code holds a test",
            fix: "move the test into a *.test.ts file next to it",
          };
      const { imports } = await readSyntax(file, project.read(file));
      return imports
        .filter(({ source = "" }) => refused.test(source))
        .map(({ line }) => ({ where: `${file}:${line}`, ...advice }));
    }),
  );
  return perFile.flat();
}

export async function checkPlacement(project: Project): Promise<Finding[]> {
  const ignored = await gitLines(
    project.root,
    ...["ls-files", "-z", "--cached", "--ignored", "--exclude-standard"],
  );
  const domainFindings = await Promise.all([
    ...project.domains.map((domain) => checkDomain(project, domain)),
    ...(project.config.pack === "bun-ts" ? [checkTestImports(project)] : []),
    ...(project.config.pack === "python" ? [checkPythonTests(project)] : []),
    ...(project.config.pack === "rust" ? [checkRustModules(project)] : []),
  ]);
  return [
    ...project.files
      .filter((file) => !file.startsWith(TOOLBOX))
      .flatMap((file) => checkFile(project, file)),
    ...domainFindings.flat(),
    ...project.irregularFiles.map((path) => ({
      where: path,
      problem: "a link or nested repository, which the checks cannot see through",
      fix: "commit the real file inside its domain",
    })),
    ...ignored.map((path) => ({
      where: path,
      problem: "tracked by git but listed in .gitignore, so tools skip it",
      fix: `untrack it (git rm --cached ${path}) or move it out of the ignored folder`,
    })),
  ];
}
