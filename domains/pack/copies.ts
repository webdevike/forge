import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Finding, Project } from "../project/index.ts";
import { runCommand } from "../shell/index.ts";
import type { Step } from "./step.ts";
import { TOOLBOX_MODULES, WORK_FOLDER } from "./toolbox.ts";

const REPORT_FOLDER = `${WORK_FOLDER}/copies`;

const SHARED_NAMES = 2;
const KEYWORDS = new Set(
  (
    "async await bool boolean break case class const continue def default else enum export extends " +
    "False false fn for from function if impl import in int interface let match mut new None not null " +
    "number object pub readonly return self Self static str string struct super switch this throw " +
    "True true try type undefined unknown use void while with yield"
  ).split(" "),
);

const fragment = z.object({ name: z.string(), start: z.number(), end: z.number() });
const report = z.object({
  duplicates: z.array(z.object({ kind: z.string(), firstFile: fragment, secondFile: fragment })),
});

type Fragment = z.infer<typeof fragment>;

export function copiesStep(project: Project): Step {
  return { id: "copies", run: () => findCopies(project) };
}

async function findCopies(project: Project): Promise<Finding[]> {
  const { root, config } = project;
  const path = join(root, REPORT_FOLDER, "jscpd-report.json");
  rmSync(path, { force: true });
  const result = await runCommand(
    [
      "bun",
      `${TOOLBOX_MODULES}/jscpd/run-jscpd.js`,
      ...["--config", ".forge/jscpd.json", "--no-gitignore"],
      ...["--reporters", "json", "--output", REPORT_FOLDER],
      config.domains,
    ],
    { cwd: root },
  );
  if (!existsSync(path)) {
    throw new Error(`jscpd did not finish:\n${result.output}`);
  }
  const { duplicates } = report.parse(JSON.parse(readFileSync(path, "utf8")));
  return duplicates
    .filter(({ firstFile, secondFile }) => !repeatsItself(firstFile, secondFile))
    .filter(
      ({ kind, firstFile, secondFile }) =>
        kind === "exact" || sharesNames(project, firstFile, secondFile),
    )
    .map(({ firstFile, secondFile }) => ({
      where: `${config.domains}/${describe(firstFile)}`,
      problem: `the same block, names aside, is also at ${config.domains}/${describe(secondFile)}`,
      fix: "keep one copy: extract it into a function in the domain that owns the idea, and call it from both places",
    }));
}

function repeatsItself(first: Fragment, second: Fragment): boolean {
  const shared = Math.min(first.end, second.end) - Math.max(first.start, second.start);
  return first.name === second.name && shared > (first.end - first.start) / 2;
}

function sharesNames(project: Project, first: Fragment, second: Fragment): boolean {
  const names = namesIn(project, second);
  return namesIn(project, first).intersection(names).size >= SHARED_NAMES;
}

function namesIn(project: Project, { name, start, end }: Fragment): Set<string> {
  const lines = project.read(`${project.config.domains}/${name}`).split("\n");
  const words =
    lines
      .slice(start - 1, end)
      .join("\n")
      .match(/[A-Za-z_]\w{2,}/g) ?? [];
  return new Set(words.filter((word) => !KEYWORDS.has(word)));
}

function describe({ name, start, end }: Fragment): string {
  return `${name}:${start}-${end}`;
}
