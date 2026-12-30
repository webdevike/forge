import type { PackId } from "./project.ts";

export interface Layout {
  readonly language: string;
  readonly sourceExtensions: readonly string[];
  readonly entryFiles: readonly string[];
  readonly mainFiles: readonly string[];
  readonly testFile: RegExp;
  readonly rootFiles: readonly string[];
  readonly checkCommand: (domains: string, domain: string) => string;
}

const layouts: Readonly<Record<PackId, Layout>> = {
  "bun-ts": {
    language: "TypeScript",
    sourceExtensions: [".ts", ".tsx"],
    entryFiles: ["index.ts"],
    mainFiles: ["main.ts"],
    testFile: /\.test\.tsx?$/,
    rootFiles: [],
    checkCommand: (domains, domain) => `bun test ${domains}/${domain}`,
  },
  python: {
    language: "Python",
    sourceExtensions: [".py"],
    entryFiles: ["__init__.py"],
    mainFiles: ["__main__.py"],
    testFile: /(^|\/)test_[^/]+\.py$/,
    rootFiles: ["__init__.py", "py.typed"],
    checkCommand: (domains, domain) => `uv run pytest ${domains}/${domain}`,
  },
  rust: {
    language: "Rust",
    sourceExtensions: [".rs"],
    entryFiles: ["src/lib.rs"],
    mainFiles: ["src/main.rs"],
    testFile: /^domains\/[^/]+\/(tests\/.+|src\/(.+\/)?tests)\.rs$/,
    rootFiles: [],
    checkCommand: (_, domain) => `cargo test --package ${domain}`,
  },
};

export function layoutOf(pack: PackId): Layout {
  return layouts[pack];
}

export function isTestFile(pack: PackId, path: string): boolean {
  return layouts[pack].testFile.test(path);
}
