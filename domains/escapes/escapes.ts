import { type Finding, isTestFile, type Project } from "../project/index.ts";
import { type EscapeRule, readSyntax } from "../syntax/index.ts";

interface Advice {
  readonly problem: string;
  readonly fix: string;
  readonly appliesTo: "tests" | "product code" | "all code";
}

const advice: Readonly<Record<EscapeRule, Advice>> = {
  "conditional test": {
    problem: "this test is switched off, or runs only on some condition",
    fix: "let it run always, or delete it",
    appliesTo: "tests",
  },
  "hidden dead code": {
    problem: "a leading underscore hides that nothing uses this",
    fix: "delete it, or drop the underscore and use it",
    appliesTo: "all code",
  },
  "generated item": {
    problem: "a macro writes public items that contracts, tests and mutation cannot see",
    fix: "write the items out, or make one generic function",
    appliesTo: "all code",
  },
  "hidden load": {
    problem: "loads code by name at run time, past the domain and dependency checks",
    fix: "use a normal import; choose between known modules with a lookup table",
    appliesTo: "all code",
  },
  "repeated example": {
    problem: "the table repeats an example",
    fix: "delete the repeated row",
    appliesTo: "tests",
  },
  "silent test": {
    problem: "this test asserts nothing",
    fix: "assert the result a caller would see, or delete the test",
    appliesTo: "all code",
  },
  "type claim": {
    problem: "a hand-written type claim, which the type checker believes without proof",
    fix: "narrow with typeof, in or isinstance where the value is used, or validate it with the library reuse.json names",
    appliesTo: "all code",
  },
  "unchecked index": {
    problem: "fails at run time when the item is missing",
    fix: "take the item in a way that names the missing case: get, first, split_at_checked, unpacking or next(iter(items), None)",
    appliesTo: "product code",
  },
  "unchecked json": {
    problem: "outside data gets a type nobody checked",
    fix: "pass it straight to the validation library reuse.json names, or type it as unknown (Python: object) and narrow it",
    appliesTo: "product code",
  },
  "unseen build": {
    problem: "code for a build that no check compiles or tests",
    fix: "make it the same in every build, or delete it",
    appliesTo: "all code",
  },
};

export async function checkEscapes(project: Project): Promise<Finding[]> {
  const perFile = await Promise.all(
    project.files.map(async (file) => {
      const isTest = isTestFile(project.config.pack, file);
      const { escapes } = await readSyntax(file, project.read(file));
      return escapes
        .filter(({ rule }) => {
          const { appliesTo } = advice[rule];
          return appliesTo === "all code" || (appliesTo === "tests") === isTest;
        })
        .map(({ rule, line, text }) => ({
          where: `${file}:${line}`,
          problem: `${advice[rule].problem}: ${text.replace(/\s+/g, " ").slice(0, 80)}`,
          fix: advice[rule].fix,
        }));
    }),
  );
  return perFile.flat();
}
