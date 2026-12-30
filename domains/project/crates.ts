import { posix, relative } from "node:path";
import { z } from "zod";
import { runCommand } from "../shell/index.ts";

export interface Crate {
  readonly folder: string;
  readonly targets: readonly string[];
  readonly dependencies: readonly {
    readonly name: string;
    readonly source: string | undefined;
    readonly path: string | undefined;
  }[];
}

const cargoMetadata = z.object({
  workspace_root: z.string(),
  packages: z.array(
    z.object({
      manifest_path: z.string(),
      targets: z.array(z.object({ src_path: z.string() })),
      dependencies: z.array(
        z.object({ name: z.string(), source: z.string().nullable(), path: z.string().optional() }),
      ),
    }),
  ),
});

export async function readCrates(root: string): Promise<Crate[]> {
  const result = await runCommand(["cargo", "metadata", "--no-deps", "--format-version", "1"], {
    cwd: root,
  });
  if (result.exitCode !== 0) {
    throw new Error(`cargo metadata failed:\n${result.output}`);
  }
  const { packages, workspace_root: workspace } = cargoMetadata.parse(JSON.parse(result.stdout));
  return packages.map((crate) => ({
    folder: posix.basename(posix.dirname(crate.manifest_path)),
    targets: crate.targets.map((target) => relative(workspace, target.src_path)),
    dependencies: crate.dependencies.map(({ name, source, path }) => ({
      name,
      source: source ?? undefined,
      path,
    })),
  }));
}
