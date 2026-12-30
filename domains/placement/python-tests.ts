import { type Finding, isTestFile, type Project } from "../project/index.ts";
import { type Definition, readSyntax } from "../syntax/index.ts";

const COLLECTED = /^test_/;
const TEST_CLASS = /^class Test/m;
const TEST_MODULE = /(^|\.)test_\w+$/;

export async function checkPythonTests(project: Project): Promise<Finding[]> {
  const sources = project.files.filter((file) => file.endsWith(".py"));
  const perFile = await Promise.all(
    sources.map((file) =>
      isTestFile("python", file) ? checkTestFile(project, file) : checkProductFile(project, file),
    ),
  );
  return perFile.flat();
}

async function checkTestFile(project: Project, file: string): Promise<Finding[]> {
  const text = project.read(file);
  const { definitions } = await readSyntax(file, text);
  const isEmpty = !(definitions.some((it) => COLLECTED.test(it.text)) || TEST_CLASS.test(text));
  if (isEmpty) {
    return [
      {
        where: file,
        problem: "named like a test file, so checks skip it, but it holds no test",
        fix: "rename it if it is product code, or delete it",
      },
    ];
  }
  const isIdle = ({ text: name, isDecorated }: Definition): boolean =>
    !(isDecorated || COLLECTED.test(name)) &&
    text.split(new RegExp(`\\b${name}\\b`)).length - 1 === 1;
  return definitions.filter(isIdle).map(({ line, text: name }) => ({
    where: `${file}:${line}`,
    problem: `pytest does not run ${name} and nothing calls it`,
    fix: `name it test_${name} so it runs, or delete it`,
  }));
}

async function checkProductFile(project: Project, file: string): Promise<Finding[]> {
  const testModules = new Set(
    project.files
      .filter((path) => isTestFile("python", path))
      .map((path) =>
        path
          .replace(/^src\//, "")
          .replace(/\.py$/, "")
          .replaceAll("/", "."),
      ),
  );
  const { imports } = await readSyntax(file, project.read(file));
  return imports
    .filter(({ source = "", names }) => {
      const modules = [source, ...names.map((name) => `${source}.${name}`)];
      return modules.some((name) => TEST_MODULE.test(name) && testModules.has(name));
    })
    .map(({ line }) => ({
      where: `${file}:${line}`,
      problem: "product code imports a test file",
      fix: "move the shared code into a module that is not named test_*",
    }));
}
