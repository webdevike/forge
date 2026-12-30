import type { Finding } from "../project/index.ts";
import { runCommand } from "../shell/index.ts";
import { toolFolders } from "./toolbox.ts";

export interface Step {
  readonly id: string;
  readonly run: () => Promise<Finding[]>;
}

export interface Tool {
  readonly command: readonly [string, ...string[]];
  readonly refuses?: RegExp;
  readonly fix: string;
}

const LISTED_LINES = 40;

export function toolStep(root: string, id: string, tools: readonly Tool[]): Step {
  return {
    id,
    run: async () => {
      const results = await Promise.all(tools.map((tool) => runTool(root, tool)));
      return results.flat();
    },
  };
}

async function runTool(root: string, { command, refuses, fix }: Tool): Promise<Finding[]> {
  const result = await runCommand(command, { cwd: root, searchFirst: toolFolders(root) });
  if (result.exitCode === 0 && refuses?.test(result.output) !== true) {
    return [];
  }
  const lines = result.output.split("\n");
  const shown = lines.length > LISTED_LINES ? [...lines.slice(0, LISTED_LINES), "..."] : lines;
  return [{ where: command.slice(0, 2).join(" "), problem: shown.join("\n    "), fix }];
}
