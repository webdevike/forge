import { basename, dirname, extname } from "node:path";
import { domainOf, type Finding, layoutOf, type Project } from "../project/index.ts";

const CODE_EXTENSIONS = new Set([
  ...[".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte", ".astro"],
  ...[".py", ".pyi", ".pyw", ".pyx", ".ipynb", ".rs", ".go", ".java", ".kt", ".swift", ".rb"],
  ...[".php", ".c", ".cc", ".cpp", ".h", ".hpp", ".cs", ".scala", ".lua", ".dart", ".ex", ".exs"],
  ...[".zig", ".sh", ".bash", ".zsh", ".fish", ".ps1", ".bat", ".cmd", ".pl"],
]);
const MANIFESTS = new Set(["package.json", "pyproject.toml", "Cargo.toml", "setup.py"]);

export function checkFile(project: Project, file: string): Finding[] {
  if (MANIFESTS.has(basename(file)) && !isAllowedManifest(project, file)) {
    return [
      {
        where: file,
        problem: "a second manifest hides dependencies and settings from the checks",
        fix: "keep one manifest at the project root (Rust: one Cargo.toml per domain)",
      },
    ];
  }
  if (CODE_EXTENSIONS.has(extname(file))) {
    return checkCode(project, file);
  }
  return project.read(file).startsWith("#!") ? [describeForeign(project, file, "script")] : [];
}

function checkCode(project: Project, file: string): Finding[] {
  const { pack, domains } = project.config;
  const layout = layoutOf(pack);
  const isDeclaration = file.endsWith(".d.ts");
  if (isDeclaration || !layout.sourceExtensions.includes(extname(file))) {
    return [describeForeign(project, file, isDeclaration ? ".d.ts" : extname(file))];
  }
  if (dirname(file) === domains && layout.rootFiles.includes(basename(file))) {
    return project.read(file).trim() === ""
      ? []
      : [
          {
            where: file,
            problem: "code in the package root, which belongs to no domain",
            fix: "leave this file empty and import from the domains themselves",
          },
        ];
  }
  if (domainOf(project, file) !== undefined) {
    return [];
  }
  return [
    {
      where: file,
      problem: "code outside a domain folder",
      fix: `move it to ${domains}/<domain>/ next to that domain's CONTEXT.md (.forge/handbook/domain-contract.md)`,
    },
  ];
}

function describeForeign(project: Project, where: string, kind: string): Finding {
  const { language, sourceExtensions } = layoutOf(project.config.pack);
  return {
    where,
    problem: `${kind} files are not checked by the ${project.config.pack} pack`,
    fix: `write it in ${language} (${sourceExtensions.join(", ")}) inside a domain`,
  };
}

function isAllowedManifest(project: Project, file: string): boolean {
  if (!file.includes("/")) {
    return true;
  }
  const isRustMember = project.config.pack === "rust" && basename(file) === "Cargo.toml";
  return isRustMember && dirname(dirname(file)) === project.config.domains;
}
