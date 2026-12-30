import { type Finding, isTestFile, layoutOf, type Project } from "../project/index.ts";
import type { Contract } from "./contract.ts";
import type { DomainFacts } from "./dependencies.ts";

const LITERAL = /^(true|false|null|undefined|None|True|False)$/;

export function checkNames(project: Project, contract: Contract): Finding[] {
  const folder = `${project.config.domains}/${contract.domain}/`;
  const code = project.files
    .filter((file) => file.startsWith(folder) && file !== contract.path)
    .map((file) => project.read(file))
    .join("\n");
  const sections = ["Purpose", "Inputs", "Outputs"].map((name) => contract.sections.get(name));
  const names = [...sections.join("\n").matchAll(/`([A-Za-z_]\w*)`/g)].flatMap(([, name]) =>
    name === undefined || contract.outputs.includes(name) || LITERAL.test(name) ? [] : [name],
  );
  return names
    .filter((name) => !new RegExp(`\\b${name}\\b`).test(code))
    .map((name) => ({
      where: contract.path,
      problem: `promises ${name}, which this domain's code and tests never mention`,
      fix: "correct the contract, or make the code do it and test it",
    }));
}

export function checkOutputs(contract: Contract, facts: DomainFacts): Finding[] {
  const exported = new Set(facts.exports.get(contract.domain) ?? []);
  const promised = new Set(contract.outputs);
  const undeclared = [...exported].filter((name) => !promised.has(name));
  const vanished = [...promised].filter((name) => !exported.has(name));
  return [
    ...undeclared.map((name) => ({
      where: contract.path,
      problem: `stale: exports ${name}, which "Outputs" does not list`,
      fix: `add "- \`${name}\`: what it gives the caller" to "Outputs", or stop exporting it`,
    })),
    ...vanished.map((name) => ({
      where: contract.path,
      problem: `stale: "Outputs" lists ${name}, which the entry file does not export`,
      fix: `delete the ${name} line, or export it from the domain's entry file`,
    })),
  ];
}

export function checkConsumers(
  project: Project,
  contract: Contract,
  facts: DomainFacts,
): Finding[] {
  return (facts.exports.get(contract.domain) ?? [])
    .filter((name) => !isConsumed(project, contract.domain, name))
    .map((name) => ({
      where: contract.path,
      problem: `nothing uses ${name}: no other domain, no test, no main file`,
      fix: `stop exporting ${name} and delete it`,
    }));
}

function isConsumed(project: Project, domain: string, name: string): boolean {
  const { pack } = project.config;
  const { entryFiles, mainFiles, sourceExtensions } = layoutOf(pack);
  const folder = `${project.config.domains}/${domain}/`;
  const mentions = (file: string): number =>
    project.read(file).split(new RegExp(`(?<!\\w)${name}(?!\\w)`)).length - 1;
  const sources = project.files.filter((file) => sourceExtensions.some((it) => file.endsWith(it)));
  const isEntry = (file: string): boolean => entryFiles.some((entry) => file === folder + entry);
  const isInside = (file: string): boolean =>
    file.startsWith(folder) &&
    !(isTestFile(pack, file) || mainFiles.some((main) => file === folder + main));
  const outside = sources.filter((file) => !isInside(file));
  const inside = sources.filter((file) => isInside(file) && !isEntry(file));
  const entryMentions = pack === "python" ? 2 : 1;
  return (
    outside.some((file) => mentions(file) > 0) ||
    inside.some((file) => mentions(file) > 1) ||
    sources.filter(isEntry).some((file) => mentions(file) > entryMentions)
  );
}
