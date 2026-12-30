import { checkComments } from "../comments/index.ts";
import { checkContracts, readContracts } from "../contract/index.ts";
import { checkEscapes } from "../escapes/index.ts";
import { checkGuardrails } from "../guardrail/index.ts";
import { findMutationHost, judgeMutation, runOnHost } from "../mutation/index.ts";
import { type Step, stepsFor } from "../pack/index.ts";
import { checkPlacement } from "../placement/index.ts";
import {
  type Change,
  domainOf,
  type Finding,
  type Project,
  resolveChange,
} from "../project/index.ts";
import { checkReuse } from "../reuse/index.ts";
import { measureMutation } from "./measure.ts";

export interface CheckOptions {
  readonly fast: boolean;
  readonly full: boolean;
  readonly only: readonly string[] | undefined;
}

const TOOL_FIX = "make the tool run; `forge doctor` shows what is missing";

export async function check(project: Project, options: CheckOptions): Promise<number> {
  const change = await resolveChange(project);
  const { findings, guardrailFiles } = await checkGuardrails(project, change);
  const hasCode = project.domains.length > 0;
  const steps: Step[] = [
    { id: "guardrails", run: () => Promise.resolve([...findings]) },
    { id: "placement", run: () => checkPlacement(project) },
    { id: "comments", run: () => checkComments(project) },
    { id: "contracts", run: () => checkContracts(project) },
    { id: "escapes", run: () => checkEscapes(project) },
    { id: "reuse", run: () => checkReuse(project) },
    ...(hasCode ? stepsFor(project, readContracts(project)) : []),
  ];
  let failures = await runSteps(selectSteps(steps, options.only));
  const skipReason = reasonToSkipMutation(hasCode, options, failures);
  if (skipReason === undefined) {
    failures += await checkMutation(project, change, options.full || guardrailFiles.length > 0);
  } else {
    console.log(`skip  mutation (${skipReason})`);
  }
  if (guardrailFiles.length > 0 && findings.length === 0) {
    console.log(`note  guardrail change, needs the owner's approval: ${guardrailFiles.join(", ")}`);
  }
  console.log(failures === 0 ? "\nforge check passed" : `\nforge check failed: ${failures} to fix`);
  return failures === 0 ? 0 : 1;
}

function selectSteps(steps: readonly Step[], only: readonly string[] | undefined): readonly Step[] {
  if (only === undefined) {
    return steps;
  }
  const known = steps.map(({ id }) => id);
  const unknown = only.filter((id) => !known.includes(id));
  if (unknown.length > 0) {
    throw new Error(`no step called ${unknown.join(", ")}; steps are ${known.join(", ")}`);
  }
  return steps.filter(({ id }) => only.includes(id));
}

async function runSteps(steps: readonly Step[]): Promise<number> {
  const outcomes = await Promise.all(
    steps.map(async ({ id, run }) => ({
      id,
      findings: await run().catch((error: unknown) => toFinding(error, TOOL_FIX)),
    })),
  );
  for (const { id, findings } of outcomes) {
    report(id, findings);
  }
  return outcomes.reduce((total, { findings }) => total + findings.length, 0);
}

function reasonToSkipMutation(
  hasCode: boolean,
  { fast, only }: CheckOptions,
  failures: number,
): string | undefined {
  if (!hasCode) {
    return "no domains yet, so no code was checked";
  }
  if (fast || only !== undefined) {
    return fast ? "--fast" : "--only";
  }
  return failures > 0 ? "fix the failures above first" : undefined;
}

async function checkMutation(
  project: Project,
  change: Change,
  everything: boolean,
): Promise<number> {
  const changed = new Set(
    change.files
      .filter((file) => !file.endsWith("CONTEXT.md"))
      .flatMap((file) => domainOf(project, file) ?? []),
  );
  const domains = everything ? project.domains : [...changed];
  if (domains.length === 0) {
    console.log("ok    mutation (no domain code changed)");
    return 0;
  }
  const host = await findMutationHost();
  try {
    const matrix =
      host === undefined
        ? await measureMutation(project, domains)
        : await runOnHost(host, project, domains, Bun.main);
    if (host !== undefined) {
      console.log(`mutation ran on ${host.address}`);
    }
    const { findings, summary } = await judgeMutation(project, change, matrix);
    report(`mutation (${domains.join(", ")}: ${summary})`, findings);
    return findings.length;
  } catch (error) {
    const findings = toFinding(
      error,
      host === undefined
        ? TOOL_FIX
        : `make it run on ${host.address}, or set FORGE_MUTATION_HOST= (empty) to run it on this machine`,
    );
    report("mutation", findings);
    return findings.length;
  }
}

function toFinding(error: unknown, fix: string): Finding[] {
  const problem = error instanceof Error ? error.message : String(error);
  return [{ where: "forge", problem, fix }];
}

function report(id: string, findings: readonly Finding[]): void {
  console.log(`${findings.length === 0 ? "ok   " : "FAIL "} ${id}`);
  for (const { where, problem, fix } of findings) {
    console.log(`  ${where}\n    ${problem}\n    fix: ${fix}`);
  }
}
