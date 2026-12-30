import { basename } from "node:path";
import { isManifest } from "./manifest.ts";

const PROTECTED_FOLDERS = [".forge/", ".github/", ".cargo/", "acceptance/"];
const PROTECTED_ROOT_FILES = new Set([
  "AGENTS.md",
  "CLAUDE.md",
  "forge.json",
  "reuse.json",
  ".gitattributes",
]);
const PROTECTED_ANYWHERE = new RegExp(
  `^(${[
    "\\.gitignore",
    "\\.ignore",
    "\\.rgignore",
    "\\.gitmodules",
    "\\.editorconfig",
    "\\.env.*",
    "\\.npmrc",
    "bunfig\\.toml",
    "\\.(oxlint|oxfmt|eslint|prettier).*",
    "(oxlint|oxfmt|eslint|prettier)\\.config\\..*",
    "(ox|es)lint-suppressions\\.json",
    "[tj]sconfig.*\\.json",
    "\\.?jscpd\\.json",
    "\\.?knip\\..*",
    "\\.?stryker\\.conf.*",
    "\\.dependency-cruiser.*",
    "\\.?lefthook(-local)?\\..*",
    "\\.pre-commit-config\\.yaml",
    "\\.?ruff\\.toml",
    "pyrightconfig\\.json",
    "\\.importlinter",
    "setup\\.cfg",
    "tox\\.ini",
    "\\.?pytest\\.(ini|toml)",
    "conftest\\.py",
    "uv\\.toml",
    "\\.python-version",
    "\\.?rustfmt\\.toml",
    "\\.?clippy\\.toml",
    "deny\\.toml",
    "rust-toolchain(\\.toml)?",
    "build\\.rs",
  ].join("|")})$`,
  "i",
);

export function isProtected(path: string): boolean {
  return (
    PROTECTED_FOLDERS.some((folder) => path.startsWith(folder)) ||
    PROTECTED_ROOT_FILES.has(path) ||
    PROTECTED_ANYWHERE.test(basename(path)) ||
    path.split("/").includes(".cargo")
  );
}

export function isGuardrailFile(path: string): boolean {
  return isProtected(path) || isManifest(path);
}
