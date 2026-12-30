import { type Finding, layoutOf, type Project } from "../project/index.ts";
import { type Contract, SECTIONS } from "./contract.ts";

const TOKEN_BUDGET = 400;
const BYTES_PER_TOKEN = 4;

export function checkShape(contract: Contract): Finding[] {
  const findings: Finding[] = [];
  const { headings } = contract;
  if (contract.title !== contract.domain) {
    findings.push({
      where: contract.path,
      problem: `the title is ${contract.title ?? "missing"}, not ${contract.domain}`,
      fix: `start the file with "# ${contract.domain}"`,
    });
  }
  if (headings.join() !== SECTIONS.join()) {
    findings.push({
      where: contract.path,
      problem: `sections are ${headings.join(", ") || "missing"}`,
      fix: `use exactly these, in order: ${SECTIONS.join(", ")}`,
    });
  }
  for (const [heading, body] of contract.sections) {
    if (body === "") {
      findings.push({
        where: contract.path,
        problem: `"${heading}" is empty`,
        fix: 'say it in one line, or write "- none"',
      });
    }
  }
  const tokens = Math.round(Buffer.byteLength(contract.text) / BYTES_PER_TOKEN);
  if (tokens > TOKEN_BUDGET) {
    findings.push({
      where: contract.path,
      problem: `about ${tokens} tokens, over the budget of ${TOKEN_BUDGET}`,
      fix: "keep only what a caller needs; a contract this long usually means the domain should be split",
    });
  }
  return findings;
}

export function checkCommand(project: Project, contract: Contract): Finding[] {
  const { pack, domains } = project.config;
  const command = layoutOf(pack).checkCommand(domains, contract.domain);
  return (contract.sections.get("Check") ?? "").includes(`\`${command}`)
    ? []
    : [
        {
          where: contract.path,
          problem: '"Check" does not name the command that tests this domain',
          fix: `write \`${command}\` there`,
        },
      ];
}

export function checkPaths(project: Project, contract: Contract): Finding[] {
  const tokens = [...contract.text.matchAll(/`([^`]+)`/g)].flatMap((match) =>
    (match[1] ?? "").split(/\s+/),
  );
  const roots = new Set(project.files.map((file) => file.split("/")[0]));
  return tokens
    .map((token) => token.replace(/\/$/, ""))
    .filter(
      (token) => token.includes("/") && roots.has(token.split("/")[0]) && !/[*<>{}$]/.test(token),
    )
    .filter(
      (token) => !project.files.some((file) => file === token || file.startsWith(`${token}/`)),
    )
    .map((token) => ({
      where: contract.path,
      problem: `names ${token}, which does not exist`,
      fix: "point it at the current path or delete the mention",
    }));
}
