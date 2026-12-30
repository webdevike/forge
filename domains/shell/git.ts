import { runCommand } from "./command.ts";

export async function git(root: string, ...args: string[]): Promise<string | undefined> {
  const result = await runCommand(["git", "-c", "core.quotePath=false", ...args], { cwd: root });
  return result.exitCode === 0 ? result.stdout : undefined;
}

export async function gitLines(root: string, ...args: string[]): Promise<string[]> {
  const output = await git(root, ...args);
  return (output ?? "").split(/[\0\n]/).filter((line) => line !== "");
}
