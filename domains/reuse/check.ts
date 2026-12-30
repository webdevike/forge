import { extname } from "node:path";
import { z } from "zod";
import { domainOf, type Finding, isTestFile, layoutOf, type Project } from "../project/index.ts";
import { type DeclaredDependency, readDeclared } from "./declared.ts";

const reuseMap = z.object({
  problems: z.record(
    z.string(),
    z.object({
      use: z.string(),
      insteadOf: z.array(z.string()),
      homemade: z.array(z.string()).default([]),
      why: z.string(),
    }),
  ),
  approved: z.record(
    z.string(),
    z.object({
      for: z.string().trim().min(1),
      license: z.string().trim().min(1),
      peers: z.array(z.string()).default([]),
    }),
  ),
});

type ReuseMap = z.infer<typeof reuseMap>;

const REUSE_PATH = "reuse.json";
const BUILT_IN = "built-in: ";

export async function checkReuse(project: Project): Promise<Finding[]> {
  if (!project.files.includes(REUSE_PATH)) {
    return [
      {
        where: REUSE_PATH,
        problem: "missing",
        fix: "restore it from the pack template (.forge/handbook/reuse-map.md)",
      },
    ];
  }
  const map = reuseMap.safeParse(JSON.parse(project.read(REUSE_PATH)));
  if (!map.success) {
    return [
      {
        where: REUSE_PATH,
        problem: z.prettifyError(map.error),
        fix: "give every approved package what it is for and the license you read (.forge/handbook/reuse-map.md)",
      },
    ];
  }
  const declared = await readDeclared(project);
  const peers = new Set(declared.flatMap(({ name }) => map.data.approved[name]?.peers ?? []));
  return [
    ...declared
      .filter(({ name, unpublishedSource }) => unpublishedSource !== undefined || !peers.has(name))
      .flatMap((dependency) => checkDependency(map.data, dependency)),
    ...project.files.flatMap((file) => checkHomemade(project, map.data, file)),
  ];
}

function checkHomemade(project: Project, { problems }: ReuseMap, file: string): Finding[] {
  if (
    domainOf(project, file) === undefined ||
    isTestFile(project.config.pack, file) ||
    !layoutOf(project.config.pack).sourceExtensions.includes(extname(file))
  ) {
    return [];
  }
  const names = file
    .slice(project.config.domains.length + 1)
    .split("/")
    .map((part) => part.replace(/\..*$/, "").replaceAll("_", "-").toLowerCase());
  return Object.entries(problems).flatMap(([problem, { use, homemade, why }]) => {
    const isWrapper =
      project.read(file).includes(use.replaceAll("-", "_")) || project.read(file).includes(use);
    return isWrapper || !names.some((name) => homemade.includes(name))
      ? []
      : [
          {
            where: file,
            problem: `looks like a home-made answer to "${problem}", which ${use} already covers`,
            fix: `use ${use} (${why}); if this is something else, name it after what it does`,
          },
        ];
  });
}

function checkDependency(
  map: ReuseMap,
  { name, where, unpublishedSource }: DeclaredDependency,
): Finding[] {
  if (unpublishedSource !== undefined) {
    return [
      {
        where,
        problem: `${name} comes from ${unpublishedSource}, not from the package registry`,
        fix: "depend on a published version so it can be pinned, licensed and audited",
      },
    ];
  }
  for (const [problem, { use, insteadOf, why }] of Object.entries(map.problems)) {
    if (name === use) {
      return [];
    }
    if (insteadOf.includes(name)) {
      const choice = use.startsWith(BUILT_IN) ? use.slice(BUILT_IN.length) : use;
      return [
        {
          where,
          problem: `${name} duplicates "${problem}", which ${choice} already covers`,
          fix: `use ${choice} (${why}) and remove ${name}`,
        },
      ];
    }
  }
  if (map.approved[name] !== undefined) {
    return [];
  }
  return [
    {
      where,
      problem: `${name} is not in ${REUSE_PATH}`,
      fix: `check that nothing mapped solves it, read its license and upkeep, then add it to "approved" in its own change (.forge/handbook/reuse-map.md)`,
    },
  ];
}
