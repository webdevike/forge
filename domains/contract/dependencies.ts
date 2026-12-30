import { posix } from "node:path";
import { isGuardrailFile } from "../guardrail/index.ts";
import { domainOf, isTestFile, layoutOf, type Project, readCrates } from "../project/index.ts";
import { type ImportReference, readSyntax, type Syntax } from "../syntax/index.ts";

export interface DomainUse {
  readonly from: string;
  readonly to: string;
  readonly where: string;
  readonly deepPath: string | undefined;
  readonly names: readonly string[];
}

export interface DomainFacts {
  readonly uses: readonly DomainUse[];
  readonly unresolved: readonly string[];
  readonly exports: ReadonlyMap<string, readonly string[]>;
  readonly openExports: readonly DomainExport[];
  readonly strayExportLists: readonly string[];
  readonly reachedFiles: readonly ReachedFile[];
}

interface DomainExport {
  readonly domain: string;
  readonly name: string;
}

interface ReachedFile {
  readonly where: string;
  readonly from: string;
  readonly owner: string | undefined;
  readonly path: string;
}

type Resolve = (
  project: Project,
  file: string,
  reference: ImportReference,
) => Omit<DomainUse, "from" | "where">[];

interface FileFacts {
  readonly uses: readonly DomainUse[];
  readonly unresolved: readonly string[];
  readonly exports: readonly string[] | undefined;
  readonly openExports: readonly string[];
  readonly strayExportLists: readonly string[];
  readonly reachedFiles: readonly ReachedFile[];
}

export async function readDomainFacts(project: Project): Promise<DomainFacts> {
  const { sourceExtensions } = layoutOf(project.config.pack);
  const crateUses = project.config.pack === "rust" ? await readCrateUses(project) : [];
  const sources = project.files.flatMap((file) => {
    const domain = domainOf(project, file);
    const isSource = sourceExtensions.some((extension) => file.endsWith(extension));
    return domain !== undefined && isSource ? [{ file, domain }] : [];
  });
  const facts = await Promise.all(
    sources.map(async ({ file, domain }) => ({
      domain,
      ...(await readFileFacts(project, file, domain)),
    })),
  );
  return {
    uses: [...crateUses, ...facts.flatMap(({ uses }) => uses)],
    unresolved: facts.flatMap(({ unresolved }) => unresolved),
    openExports: facts.flatMap(({ domain, openExports }) =>
      openExports.map((name) => ({ domain, name })),
    ),
    strayExportLists: facts.flatMap(({ strayExportLists }) => strayExportLists),
    reachedFiles: facts.flatMap(({ reachedFiles }) => reachedFiles),
    exports: new Map(
      facts.flatMap(({ domain, exports }): [string, readonly string[]][] =>
        exports === undefined ? [] : [[domain, exports]],
      ),
    ),
  };
}

async function readFileFacts(project: Project, file: string, from: string): Promise<FileFacts> {
  const { entryFiles } = layoutOf(project.config.pack);
  const resolve = project.config.pack === "python" ? resolvePython : resolveTypeScript;
  const syntax = await readSyntax(file, project.read(file));
  const isEntry = entryFiles.some((entry) => file === `${project.config.domains}/${from}/${entry}`);
  return {
    exports: isEntry ? syntax.exports : undefined,
    openExports: isEntry ? syntax.openExports : [],
    strayExportLists:
      project.config.pack === "python" && !isEntry && syntax.exports.length > 0 ? [file] : [],
    reachedFiles: findReachedFiles(project, file, from, syntax),
    unresolved: syntax.imports
      .filter(({ source }) => source === undefined)
      .map(({ line }) => `${file}:${line}`),
    uses: syntax.imports.flatMap((reference) =>
      resolve(project, file, reference)
        .filter((use) => use.to !== from || isPrivateTestImport(project, file, use.deepPath))
        .map((use) => ({ ...use, from, where: `${file}:${reference.line}` })),
    ),
  };
}

function isPrivateTestImport(project: Project, file: string, target: string | undefined): boolean {
  const { pack } = project.config;
  return isTestFile(pack, file) && target !== undefined && !/(^|[/._-])test/.test(target);
}

function findReachedFiles(
  project: Project,
  file: string,
  from: string,
  { strings, imports }: Syntax,
): ReachedFile[] {
  const domainFiles = `${project.config.domains}/`;
  const imported = new Set(imports.map(({ source }) => source));
  return strings
    .filter(({ text }) => text.includes("/") || project.files.includes(text))
    .flatMap(({ text, line }) => {
      const beside = posix.join(posix.dirname(file), text);
      const path = [beside, posix.normalize(text)].find((it) => project.files.includes(it));
      if (path === undefined || isGuardrailFile(path) || path.endsWith(".md")) {
        return [];
      }
      const owner = domainOf(project, path);
      const isImportedCode = imported.has(text) && path.startsWith(domainFiles);
      return owner === from || isImportedCode
        ? []
        : [{ where: `${file}:${line}`, from, owner, path }];
    });
}

const resolveTypeScript: Resolve = (project, file, { source = "", names }) => {
  if (!(source.startsWith(".") || source.startsWith("/"))) {
    return [];
  }
  const target = posix.normalize(posix.join(posix.dirname(file), source));
  const to = domainOf(project, target);
  if (to === undefined) {
    return [];
  }
  const entry = `${project.config.domains}/${to}/index.ts`;
  return [{ to, deepPath: target === entry ? undefined : target, names }];
};

const resolvePython: Resolve = (project, file, { source = "", names }) => {
  const packageName = posix.basename(project.config.domains);
  const absolute = absoluteModule(project, file, source);
  const [root, domain, ...inner] = absolute.split(".");
  if (root !== packageName) {
    return [];
  }
  if (domain === undefined) {
    return names
      .filter((name) => project.domains.includes(name))
      .map((to) => ({ to, deepPath: undefined, names: [] }));
  }
  if (!project.domains.includes(domain)) {
    return [];
  }
  return [{ to: domain, deepPath: inner.length > 0 ? absolute : undefined, names }];
};

function absoluteModule(project: Project, file: string, source: string): string {
  const dots = /^\.+/.exec(source)?.[0].length ?? 0;
  if (dots === 0) {
    return source;
  }
  const sourceRoot = posix.dirname(project.config.domains);
  const packagePath = posix.relative(sourceRoot, posix.dirname(file)).split("/");
  const kept = packagePath.slice(0, packagePath.length - (dots - 1));
  return [...kept, source.slice(dots)].filter((part) => part !== "").join(".");
}

async function readCrateUses(project: Project): Promise<DomainUse[]> {
  const crates = await readCrates(project.root);
  return crates.flatMap(({ folder, dependencies }) =>
    dependencies.flatMap(({ name, path }) =>
      path === undefined
        ? []
        : [
            {
              from: folder,
              to: posix.basename(path),
              where: `${project.config.domains}/${folder}/Cargo.toml (${name})`,
              deepPath: undefined,
              names: [],
            },
          ],
    ),
  );
}
