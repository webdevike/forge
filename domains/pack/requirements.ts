import type { PackId } from "../project/index.ts";

export interface Requirement {
  readonly name: string;
  readonly command: readonly [string, ...string[]];
  readonly minimum: string;
  readonly install: string;
}

const BUN: Requirement = {
  name: "bun",
  command: ["bun", "--version"],
  minimum: "1.4.2",
  install: "https://bun.com/docs/installation",
};
const GIT: Requirement = {
  name: "git",
  command: ["git", "--version"],
  minimum: "2.30.0",
  install: "https://git-scm.com/downloads",
};
const cargoTool = (name: string, minimum: string): Requirement => ({
  name,
  command: ["cargo", name.replace("cargo-", ""), "--version"],
  minimum,
  install: `cargo install --locked ${name}@${minimum}`,
});

const byPack: Readonly<Record<PackId, readonly Requirement[]>> = {
  "bun-ts": [
    {
      name: "node",
      command: ["node", "--version"],
      minimum: "22.12.0",
      install: "https://nodejs.org/en/download",
    },
  ],
  python: [
    {
      name: "uv",
      command: ["uv", "--version"],
      minimum: "0.12.0",
      install: "https://docs.astral.sh/uv/getting-started/installation/",
    },
  ],
  rust: [
    {
      name: "cargo",
      command: ["cargo", "--version"],
      minimum: "1.99.0",
      install: "https://rustup.rs",
    },
    cargoTool("cargo-deny", "0.22.3"),
    cargoTool("cargo-machete", "0.10.1"),
    cargoTool("cargo-mutants", "27.1.0"),
  ],
};

export function requirementsFor(packs: readonly PackId[]): Requirement[] {
  return [GIT, BUN, ...packs.flatMap((pack) => byPack[pack])];
}
