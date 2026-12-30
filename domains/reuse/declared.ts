import { basename } from "node:path";
import { type Project, readCrates } from "../project/index.ts";

export interface DeclaredDependency {
  readonly name: string;
  readonly where: string;
  readonly unpublishedSource: string | undefined;
}

type Table = Readonly<Record<string, unknown>>;

const NPM_KINDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
  "overrides",
];
const NPM_ALIAS = /^npm:(@?[^@]+)/;
const NPM_REGISTRY_RANGE = /^[\d^~<>=*x|. -]+(-[\w.]+)?$|^(latest|next)$/;
const PYTHON_REQUIREMENT = /^\s*([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*(@.*)?/;
const FORGE_GROUP = "forge";

export function readDeclared(project: Project): Promise<DeclaredDependency[]> {
  switch (project.config.pack) {
    case "bun-ts":
      return Promise.resolve(readNpm(project));
    case "python":
      return Promise.resolve(readPython(project));
    case "rust":
      return readCargo(project);
    default:
      return project.config.pack satisfies never;
  }
}

function readNpm(project: Project): DeclaredDependency[] {
  const parsed: unknown = JSON.parse(project.read("package.json"));
  const manifest = asTable(parsed);
  return NPM_KINDS.flatMap((kind) =>
    Object.entries(asTable(manifest[kind])).map(([alias, spec]) => {
      const range = String(spec);
      const aliased = NPM_ALIAS.exec(range)?.[1];
      const isPublished = aliased !== undefined || NPM_REGISTRY_RANGE.test(range);
      return {
        name: aliased ?? alias,
        where: `package.json ${kind}`,
        unpublishedSource: isPublished ? undefined : range,
      };
    }),
  );
}

function readPython(project: Project): DeclaredDependency[] {
  const manifest = asTable(Bun.TOML.parse(project.read("pyproject.toml")));
  const core = asTable(manifest.project);
  const groups = [
    ["dependencies", core.dependencies] as const,
    ...Object.entries(asTable(core["optional-dependencies"])),
    ...Object.entries(asTable(manifest["dependency-groups"])).filter(
      ([group]) => group !== FORGE_GROUP,
    ),
  ];
  return groups.flatMap(([group, requirements]) =>
    asList(requirements).flatMap((requirement) => {
      const match = PYTHON_REQUIREMENT.exec(String(requirement));
      const name = match?.[1];
      return name === undefined
        ? []
        : [
            {
              name: name.toLowerCase().replaceAll(/[._]+/g, "-"),
              where: `pyproject.toml ${group}`,
              unpublishedSource: match?.[2],
            },
          ];
    }),
  );
}

async function readCargo(project: Project): Promise<DeclaredDependency[]> {
  const crates = await readCrates(project.root);
  return crates.flatMap(({ folder, dependencies }) =>
    dependencies
      .filter(({ path }) => path === undefined || !project.domains.includes(basename(path)))
      .map(({ name, source, path }) => ({
        name,
        where: `Cargo.toml of ${folder}`,
        unpublishedSource: source?.startsWith("registry+") === true ? undefined : (path ?? source),
      })),
  );
}

function asTable(value: unknown): Table {
  return typeof value === "object" && value !== null ? { ...value } : {};
}

function asList(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}
