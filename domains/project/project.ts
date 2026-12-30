import { existsSync, lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { gitLines } from "../shell/index.ts";

export const packIds = ["bun-ts", "python", "rust"] as const;
export type PackId = (typeof packIds)[number];

const forgeConfig = z.object({
  name: z.string(),
  pack: z.enum(packIds),
  domains: z.string(),
  minimumMutationScore: z.number().min(0).max(100),
  approvedDirectives: z
    .array(z.object({ file: z.string(), text: z.string(), reason: z.string() }))
    .default([]),
  exemptFolders: z.array(z.object({ path: z.string(), reason: z.string().min(1) })).default([]),
});

export type ForgeConfig = z.infer<typeof forgeConfig>;

export interface Project {
  readonly root: string;
  readonly config: ForgeConfig;
  readonly files: readonly string[];
  readonly irregularFiles: readonly string[];
  readonly domains: readonly string[];
  readonly read: (path: string) => string;
}

export async function loadProject(root: string): Promise<Project> {
  const configPath = join(root, "forge.json");
  if (!existsSync(configPath)) {
    throw new Error(`no forge.json in ${root}; start a project with \`forge new <pack> <name>\``);
  }
  const parsed = forgeConfig.safeParse(JSON.parse(readFileSync(configPath, "utf8")));
  if (!parsed.success) {
    throw new Error(`forge.json is not valid:\n${z.prettifyError(parsed.error)}`);
  }
  const config = parsed.data;
  const listed = await gitLines(
    root,
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
  );
  const exempt = config.exemptFolders.map(({ path }) => `${path}/`);
  const checked = new Set(
    listed.filter((path) => !exempt.some((folder) => path.startsWith(folder))),
  );
  const kinds = Map.groupBy(checked, (path) => kindOf(root, path));
  const files = (kinds.get("file") ?? []).sort();
  const prefix = `${config.domains}/`;
  const domains = new Set<string>();
  for (const file of files) {
    const [domain, ...rest] = file.startsWith(prefix) ? file.slice(prefix.length).split("/") : [];
    if (domain !== undefined && rest.length > 0) {
      domains.add(domain);
    }
  }
  return {
    root,
    config,
    files,
    irregularFiles: kinds.get("irregular") ?? [],
    domains: [...domains].sort(),
    read: (path) => readFileSync(join(root, path), "utf8"),
  };
}

export function domainOf(project: Project, path: string): string | undefined {
  const prefix = `${project.config.domains}/`;
  const [domain] = path.startsWith(prefix) ? path.slice(prefix.length).split("/") : [];
  return project.domains.find((known) => known === domain);
}

function kindOf(root: string, path: string): "file" | "irregular" | "missing" {
  const status = lstatSync(join(root, path), { throwIfNoEntry: false });
  if (status === undefined) {
    return "missing";
  }
  return status.isFile() ? "file" : "irregular";
}
