import type { Project } from "../project/index.ts";
import { copiesStep } from "./copies.ts";
import { type Step, toolStep } from "./step.ts";

export function rustSteps(project: Project): Step[] {
  const { root } = project;
  const lint = ["cargo", "clippy", "--workspace", "--all-targets", "--locked"] as const;
  const test = ["cargo", "test", "--workspace", "--locked", "--quiet"] as const;
  const lintFix = "fix the cause clippy or the compiler names; do not allow the lint";
  const testFix = "fix the code, or the test if the promise changed";
  return [
    toolStep(root, "style", [
      { command: ["cargo", "fmt", "--all", "--check"], fix: "run `cargo fmt --all`" },
    ]),
    toolStep(root, "lint", [
      { command: [...lint, "--", "-D", "warnings"], fix: lintFix },
      { command: [...lint, "--all-features", "--", "-D", "warnings"], fix: lintFix },
    ]),
    toolStep(root, "licenses", [
      {
        command: ["cargo", "deny", "--all-features", "check", "bans", "licenses", "sources"],
        fix: "drop the crate, or pick one whose license and source deny.toml accepts",
      },
    ]),
    toolStep(root, "unused", [
      {
        command: ["cargo", "machete", "--with-metadata"],
        fix: "remove the unused dependency from that Cargo.toml",
      },
    ]),
    copiesStep(project),
    toolStep(root, "tests", [
      { command: test, fix: testFix },
      { command: [...test, "--all-features"], fix: testFix },
    ]),
  ];
}
