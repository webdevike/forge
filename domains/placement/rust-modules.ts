import { posix } from "node:path";
import { type Finding, type Project, readCrates } from "../project/index.ts";
import { readSyntax } from "../syntax/index.ts";

const ROOT_MODULES = new Set(["lib.rs", "main.rs", "mod.rs"]);

export async function checkRustModules(project: Project): Promise<Finding[]> {
  const crates = await readCrates(project.root);
  const targets = crates.flatMap(({ targets: listed }) => listed);
  const reached = new Set<string>();
  const queue = targets.map((path) => ({ path, isRoot: true }));
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    if (reached.has(next.path) || !project.files.includes(next.path)) {
      continue;
    }
    reached.add(next.path);
    const { childModules } = await readSyntax(next.path, project.read(next.path));
    const base = childFolder(next.path, next.isRoot);
    for (const child of childModules) {
      queue.push(
        { path: `${base}/${child}.rs`, isRoot: false },
        { path: `${base}/${child}/mod.rs`, isRoot: false },
      );
    }
  }
  return project.files
    .filter((file) => file.endsWith(".rs") && !reached.has(file))
    .map((where) => ({
      where,
      problem: "cargo never compiles this file, so no check sees it",
      fix: "declare it with mod in its parent module, move the test directly into tests/, or delete it",
    }));
}

function childFolder(path: string, isRoot: boolean): string {
  const folder = posix.dirname(path);
  return isRoot || ROOT_MODULES.has(posix.basename(path))
    ? folder
    : `${folder}/${posix.basename(path, ".rs")}`;
}
