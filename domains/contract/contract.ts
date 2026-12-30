import type { Project } from "../project/index.ts";

export const SECTIONS = ["Purpose", "Inputs", "Outputs", "Check", "Depends on"] as const;
type Section = (typeof SECTIONS)[number];

export interface Contract {
  readonly domain: string;
  readonly path: string;
  readonly text: string;
  readonly title: string | undefined;
  readonly headings: readonly string[];
  readonly sections: ReadonlyMap<string, string>;
  readonly dependsOn: readonly string[];
  readonly outputs: readonly string[];
}

export function contractPath(project: Project, domain: string): string {
  return `${project.config.domains}/${domain}/CONTEXT.md`;
}

export function readContracts(project: Project): Contract[] {
  return project.domains.flatMap((domain) => {
    const path = contractPath(project, domain);
    return project.files.includes(path) ? [parseContract(domain, path, project.read(path))] : [];
  });
}

function parseContract(domain: string, path: string, text: string): Contract {
  const [head = "", ...blocks] = text.replaceAll("\r\n", "\n").split(/^## /m);
  const sections = new Map(
    blocks.map((block): [string, string] => {
      const [heading = "", ...body] = block.split("\n");
      return [heading.trim(), body.join("\n").trim()];
    }),
  );
  const items = (section: Section, pattern: RegExp): string[] =>
    [...(sections.get(section) ?? "").matchAll(pattern)].flatMap((match) => match[1] ?? []);
  return {
    domain,
    path,
    text,
    title: /^# (\S+)\s*$/m.exec(head)?.[1],
    headings: blocks.map((block) => (block.split("\n")[0] ?? "").trim()),
    sections,
    dependsOn: items("Depends on", /^- `([^`]+)`/gm),
    outputs: items("Outputs", /^- `([^`]+)`/gm),
  };
}
