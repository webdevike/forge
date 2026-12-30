import type { Finding, Project } from "../project/index.ts";
import type { Contract } from "./contract.ts";
import type { DomainFacts, DomainUse } from "./dependencies.ts";

const NONE = /^- none\b/m;

export function checkDependencies(
  project: Project,
  contract: Contract,
  facts: DomainFacts,
): Finding[] {
  const used = new Set(
    facts.uses.filter((use) => use.from === contract.domain).map((use) => use.to),
  );
  const findings: Finding[] = [];
  if (contract.dependsOn.length === 0 && !NONE.test(contract.sections.get("Depends on") ?? "")) {
    findings.push({
      where: contract.path,
      problem: '"Depends on" lists nothing',
      fix: 'write one "- `domain`: reason" line per dependency, or "- none"',
    });
  }
  for (const dependency of contract.dependsOn) {
    if (!project.domains.includes(dependency)) {
      findings.push({
        where: contract.path,
        problem: `depends on ${dependency}, which is not a domain`,
        fix: `name one of: ${project.domains.join(", ")}`,
      });
    } else if (!used.has(dependency)) {
      findings.push({
        where: contract.path,
        problem: `stale: depends on ${dependency} but no file imports it`,
        fix: `delete the ${dependency} line from "Depends on" and run \`forge map\``,
      });
    }
  }
  return findings;
}

export function checkCycles(contracts: readonly Contract[]): Finding[] {
  const edges = new Map(contracts.map((contract) => [contract.domain, contract.dependsOn]));
  const reaches = (from: string, target: string, seen: Set<string>): boolean =>
    (edges.get(from) ?? []).some((next) => {
      if (next === target) {
        return true;
      }
      if (seen.has(next)) {
        return false;
      }
      seen.add(next);
      return reaches(next, target, seen);
    });
  return contracts
    .filter((contract) => reaches(contract.domain, contract.domain, new Set()))
    .map((contract) => ({
      where: contract.path,
      problem: `${contract.domain} depends on itself through other domains`,
      fix: "move the shared part into its own domain that both depend on",
    }));
}

export function checkEdges(contracts: readonly Contract[], facts: DomainFacts): Finding[] {
  return facts.uses.flatMap((use) => [
    ...(use.from === use.to ? [] : checkEdge(contracts, use)),
    ...checkDepth(use, facts.exports.get(use.to) ?? []),
  ]);
}

function checkEdge(contracts: readonly Contract[], { from, to, where }: DomainUse): Finding[] {
  const allowed = contracts.find((contract) => contract.domain === from)?.dependsOn ?? [];
  return allowed.includes(to)
    ? []
    : [
        {
          where,
          problem: `${from} may not depend on ${to}`,
          fix: `remove the import, or, if the edge is right, add "- \`${to}\`: reason" to "Depends on" in ${from}/CONTEXT.md and run \`forge map\``,
        },
      ];
}

function checkDepth(
  { to, where, names, deepPath }: DomainUse,
  exported: readonly string[],
): Finding[] {
  const hidden = names.filter((name) => !exported.includes(name));
  return deepPath === undefined && hidden.length === 0
    ? []
    : [
        {
          where,
          problem: `reaches inside ${to}, past its entry file (${deepPath ?? hidden.join(", ")})`,
          fix: `import only what ${to} exports from its entry file; export it there if it belongs in the contract`,
        },
      ];
}

export function checkHiddenEdges(facts: DomainFacts): Finding[] {
  return [
    ...facts.unresolved.map((where) => ({
      where,
      problem: "loads a module whose name is computed at run time, so its domain edge is invisible",
      fix: "import it by a literal name; choose between known modules with a lookup table",
    })),
    ...facts.openExports.map(({ domain, name }) => ({
      where: domain,
      problem: `${domain} exports the whole of ${name}, so its contract cannot list what callers may use`,
      fix: "export each public name on its own from the entry file",
    })),
    ...facts.strayExportLists.map((where) => ({
      where,
      problem: "__all__ outside an entry file, which hides unused code",
      fix: "delete it; only __init__.py of a domain lists exports",
    })),
    ...facts.reachedFiles.map(({ where, from, owner, path }) => ({
      where,
      problem: `${from} reads ${path}, ${owner === undefined ? "which no domain owns" : "a file inside another domain"}`,
      fix:
        owner === undefined
          ? `move it into the ${from} folder, or into the domain that owns the idea`
          : "ask that domain for the value through its entry file",
    })),
  ];
}
