import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { runCommand } from "../shell/index.ts";
import type { KillMatrix, MutantStatus } from "./matrix.ts";
import type { MutationRun } from "./run.ts";

const place = z.object({ line: z.number(), column: z.number() });
const position = z.object({ start: place, end: place.optional() });
const strykerReport = z.object({
  files: z.record(
    z.string(),
    z.object({
      mutants: z.array(
        z.object({
          status: z.string(),
          mutatorName: z.string(),
          replacement: z.string().default(""),
          killedBy: z.array(z.string()).default([]),
          location: position,
        }),
      ),
    }),
  ),
  testFiles: z
    .record(
      z.string(),
      z.object({
        source: z.string().default(""),
        tests: z.array(
          z.object({ id: z.string(), name: z.string(), location: position.optional() }),
        ),
      }),
    )
    .default({}),
});

type StrykerReport = z.infer<typeof strykerReport>;

const REPORT = ".forge/.tmp/mutation.json";
const TEST_CALL = /^\s*(test|it|([a-z]\w*\.)?(effect|live|scoped|scopedLive))\b/;
const STATUSES: Readonly<Record<string, MutantStatus>> = {
  Killed: "killed",
  Timeout: "killed",
  Survived: "survived",
  NoCoverage: "uncovered",
};

export async function runStryker({ root, domains, searchFirst }: MutationRun): Promise<KillMatrix> {
  const mutate = domains.flatMap((domain) => [
    ...[".ts", ".tsx"].flatMap((extension) => [
      `domains/${domain}/**/*${extension}`,
      `!domains/${domain}/**/*.test${extension}`,
    ]),
    `!domains/${domain}/main.ts`,
  ]);
  const report = join(root, REPORT);
  await Bun.file(report)
    .delete()
    .catch(() => undefined);
  const result = await runCommand(
    ["stryker", "run", ".forge/stryker.config.json", "--mutate", mutate.join(",")],
    { cwd: root, searchFirst },
  );
  if (!existsSync(report)) {
    if (result.exitCode === 0) {
      return { mutants: [], tests: [] };
    }
    throw new Error(`stryker did not finish:\n${result.output}`);
  }
  return toMatrix(strykerReport.parse(JSON.parse(readFileSync(report, "utf8"))));
}

function toMatrix(report: StrykerReport): KillMatrix {
  const testIds = new Map<string, string>();
  const tests = Object.entries(report.testFiles).flatMap(([file, { source, tests: listed }]) => {
    const lines = source.split("\n");
    const byDeclaration = Map.groupBy(listed, (test) => test.location?.start.line ?? test.name);
    return [...byDeclaration].map(([key, variants]) => {
      const id = `${file}:${key}`;
      for (const variant of variants) {
        testIds.set(variant.id, id);
      }
      const above = typeof key === "number" ? lines.slice(0, key - 1) : [];
      return {
        id,
        file,
        declaration: above.findLast((line) => TEST_CALL.test(line))?.trim() ?? id,
      };
    });
  });
  const mutants = Object.entries(report.files).flatMap(([file, { mutants: listed }]) =>
    listed.flatMap((mutant) => {
      const status = STATUSES[mutant.status];
      return status === undefined
        ? []
        : [
            {
              file,
              line: mutant.location.start.line,
              lastLine: (mutant.location.end ?? mutant.location.start).line,
              change: `${mutant.mutatorName} to ${mutant.replacement.replace(/\s+/g, " ").slice(0, 60)}`,
              expression: JSON.stringify(mutant.location),
              isDetail: mutant.mutatorName === "StringLiteral",
              status,
              killedBy: mutant.killedBy.flatMap((id) => testIds.get(id) ?? []),
            },
          ];
    }),
  );
  return { mutants, tests };
}
