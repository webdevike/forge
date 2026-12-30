import { join } from "node:path";

export const TOOLBOX_MODULES = ".forge/node_modules";
export const WORK_FOLDER = ".forge/.tmp";

export function toolFolders(root: string): string[] {
  return [join(root, TOOLBOX_MODULES, ".bin"), join(root, ".venv", "bin")];
}
