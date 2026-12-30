import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { PlantableBug } from "../syntax/index.ts";
import type { Mutant } from "./matrix.ts";

const COPY_FOLDER = ".forge/.tmp/planted";

export interface PlantedFile {
  readonly file: string;
  readonly text: string;
  readonly bugs: readonly PlantableBug[];
}

export type TestRun =
  | { readonly outcome: "does not build" | "takes too long" | "passes" }
  | { readonly outcome: "fails"; readonly failed: readonly string[] };

export function copyProject(root: string, files: readonly string[]): string {
  const copy = join(root, COPY_FOLDER);
  rmSync(copy, { recursive: true, force: true });
  for (const file of files) {
    mkdirSync(dirname(join(copy, file)), { recursive: true });
    cpSync(join(root, file), join(copy, file));
  }
  return copy;
}

export async function plantBugs(
  copy: string,
  planted: readonly PlantedFile[],
  runTests: (file: string) => Promise<TestRun>,
): Promise<Mutant[]> {
  const mutants: Mutant[] = [];
  for (const { file, text, bugs } of planted) {
    for (const bug of bugs) {
      writeFileSync(join(copy, file), plant(text, bug));
      const run = await runTests(file);
      if (run.outcome !== "does not build") {
        mutants.push(describe(file, text, bug, run));
      }
    }
    writeFileSync(join(copy, file), text);
  }
  return mutants;
}

function plant(text: string, { start, end, replacement }: PlantableBug): string {
  return `${text.slice(0, start)}${replacement}${text.slice(end)}`;
}

function describe(file: string, text: string, bug: PlantableBug, run: TestRun): Mutant {
  const original = text.slice(bug.start, bug.end).replace(/\s+/g, " ").slice(0, 60);
  return {
    file,
    line: bug.line,
    lastLine: bug.lastLine,
    change: `${original} to ${bug.replacement.replace(/\s+/g, " ").slice(0, 60) || "nothing"}`,
    expression: `${bug.start}-${bug.end}`,
    isDetail: false,
    status: run.outcome === "passes" ? "survived" : "killed",
    killedBy: run.outcome === "fails" ? run.failed : [],
  };
}
