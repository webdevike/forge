import type { Finding, Project } from "../project/index.ts";
import { type Contract, contractPath, readContracts, SECTIONS } from "./contract.ts";
import { readDomainFacts } from "./dependencies.ts";
import { checkCycles, checkDependencies, checkEdges, checkHiddenEdges } from "./edges.ts";
import { MAP_PATH, renderMap } from "./map.ts";
import { checkCommand, checkPaths, checkShape } from "./shape.ts";
import { checkConsumers, checkNames, checkOutputs } from "./truth.ts";

export async function checkContracts(project: Project): Promise<Finding[]> {
  const contracts = readContracts(project);
  const facts = await readDomainFacts(project);
  const missing = project.domains
    .filter((domain) => !contracts.some((contract) => contract.domain === domain))
    .map((domain) => ({
      where: contractPath(project, domain),
      problem: `domain ${domain} has no contract`,
      fix: `write CONTEXT.md with ${SECTIONS.map((section) => `"## ${section}"`).join(", ")} (.forge/handbook/domain-contract.md)`,
    }));
  return [
    ...missing,
    ...contracts.flatMap((contract) => [
      ...checkShape(contract),
      ...checkCommand(project, contract),
      ...checkNames(project, contract),
      ...checkConsumers(project, contract, facts),
      ...checkPaths(project, contract),
      ...checkDependencies(project, contract, facts),
      ...checkOutputs(contract, facts),
    ]),
    ...checkEdges(contracts, facts),
    ...checkHiddenEdges(facts),
    ...checkCycles(contracts),
    ...checkMap(project, contracts),
  ];
}

function checkMap(project: Project, contracts: readonly Contract[]): Finding[] {
  const current = project.files.includes(MAP_PATH)
    ? project.read(MAP_PATH).replaceAll("\r\n", "\n")
    : undefined;
  if (current === renderMap(contracts)) {
    return [];
  }
  return [
    {
      where: MAP_PATH,
      problem: "does not match the domain contracts",
      fix: "run `forge map` and commit the result",
    },
  ];
}
