import { basename } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";

const table = z.record(z.string(), z.unknown());

type Table = z.infer<typeof table>;

interface ManifestShape {
  readonly parse: (text: string) => unknown;
  readonly featureKeys: readonly string[];
  readonly untouched: Table;
}

const NPM: ManifestShape = {
  parse: JSON.parse,
  featureKeys: [
    "version",
    "description",
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ],
  untouched: {},
};

const PYTHON: ManifestShape = {
  parse: Bun.TOML.parse,
  featureKeys: [
    "project.version",
    "project.description",
    "project.dependencies",
    "project.optional-dependencies",
    "project.scripts",
    "dependency-groups.dev",
  ],
  untouched: {},
};

const CARGO_WORKSPACE: ManifestShape = {
  parse: Bun.TOML.parse,
  featureKeys: ["workspace.dependencies", "workspace.package.version"],
  untouched: {},
};

const CARGO_MEMBER: ManifestShape = {
  parse: Bun.TOML.parse,
  featureKeys: [
    "package.name",
    "package.version",
    "package.description",
    "package.edition",
    "package.rust-version",
    "package.publish",
    "features",
    "dependencies",
    "dev-dependencies",
  ],
  untouched: { lints: { workspace: true } },
};

export function isManifest(path: string): boolean {
  return shapeOf(path) !== undefined;
}

export function changesGuardedKeys(
  path: string,
  before: string | undefined,
  after: string | undefined,
): boolean {
  const shape = shapeOf(path);
  if (
    shape === undefined ||
    (after === undefined && basename(path) === "Cargo.toml" && path !== "Cargo.toml")
  ) {
    return false;
  }
  return !isDeepStrictEqual(guardedPart(shape, before), guardedPart(shape, after));
}

function shapeOf(path: string): ManifestShape | undefined {
  switch (path) {
    case "package.json":
      return NPM;
    case "pyproject.toml":
      return PYTHON;
    case "Cargo.toml":
      return CARGO_WORKSPACE;
    default:
      return basename(path) === "Cargo.toml" ? CARGO_MEMBER : undefined;
  }
}

function guardedPart(shape: ManifestShape, text: string | undefined): Table {
  if (text === undefined) {
    return shape.untouched;
  }
  return shape.featureKeys.reduce(
    (manifest: Table, key) => withoutKey(manifest, key.split(".")),
    table.parse(shape.parse(text)),
  );
}

function withoutKey(settings: Table, [key = "", ...rest]: readonly string[]): Table {
  const { [key]: removed, ...others } = settings;
  const inner = table.safeParse(removed);
  if (rest.length === 0 || removed === undefined) {
    return others;
  }
  if (!inner.success) {
    return settings;
  }
  const kept = withoutKey(inner.data, rest);
  return Object.keys(kept).length === 0 ? others : { ...others, [key]: kept };
}
