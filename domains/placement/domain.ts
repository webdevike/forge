import { basename, extname } from "node:path";
import { type Finding, isTestFile, layoutOf, type Project } from "../project/index.ts";
import { readSyntax } from "../syntax/index.ts";

const LAYER_NAMES = new Set(
  "types models interfaces utils util helpers common shared services lib misc constants".split(" "),
);

export async function checkDomain(project: Project, domain: string): Promise<Finding[]> {
  const { pack, domains } = project.config;
  const layout = layoutOf(pack);
  const folder = `${domains}/${domain}`;
  const sources = project.files.filter(
    (file) => file.startsWith(`${folder}/`) && layout.sourceExtensions.includes(extname(file)),
  );
  const mainNames = new Set(layout.mainFiles.map((main) => basename(main)));
  const isMain = (file: string): boolean => mainNames.has(basename(file));
  const behavior = await Promise.all(
    sources.filter((file) => !isMain(file)).map((file) => readSyntax(file, project.read(file))),
  );
  const needsTest = behavior.some((syntax) => syntax.hasBehavior);
  const isTested = sources.some(
    (file) => isTestFile(pack, file) || project.read(file).includes("#[cfg(test)]"),
  );
  const entries = [...layout.entryFiles, ...layout.mainFiles].map((entry) => `${folder}/${entry}`);
  const mains = await Promise.all(
    sources.filter(isMain).map((file) => checkMain(project, folder, file)),
  );
  return [
    ...(LAYER_NAMES.has(domain.replaceAll("_", "-"))
      ? [
          {
            where: folder,
            problem: `${domain} names a technical layer, not a business idea`,
            fix: "move each part to the domain that owns its idea, and name a shared idea after what it is",
          },
        ]
      : []),
    ...(entries.some((entry) => sources.includes(entry))
      ? []
      : [
          {
            where: folder,
            problem: "the domain has no entry file",
            fix: `add ${folder}/${layout.entryFiles[0]} that exports what other domains may use`,
          },
        ]),
    ...(needsTest && !isTested
      ? [
          {
            where: folder,
            problem: "the domain has code but no test",
            fix: "add one test through the domain's entry file for the behavior its CONTEXT.md promises",
          },
        ]
      : []),
    ...mains.flat(),
  ];
}

async function checkMain(project: Project, folder: string, file: string): Promise<Finding[]> {
  const allowed = layoutOf(project.config.pack).mainFiles.map((main) => `${folder}/${main}`);
  if (!allowed.includes(file)) {
    return [
      {
        where: file,
        problem: "a second main file, which mutation testing skips",
        fix: `keep one start-up file per domain (${allowed.join(", ")}); start another program from its own domain`,
      },
    ];
  }
  const { logic } = await readSyntax(file, project.read(file));
  return logic.map(({ line, text }) => ({
    where: `${file}:${line}`,
    problem: `logic in a main file, which no test reaches: ${text.replace(/\s+/g, " ").slice(0, 60)}`,
    fix: "move it into a tested module of this domain; main only reads inputs, calls it and prints",
  }));
}
