import { expect, test } from "bun:test";
import { loadProject } from "../project/index.ts";
import { createSample } from "../sample/index.ts";
import { checkReuse } from "./index.ts";

const map = JSON.stringify({
  problems: { dates: { use: "date-fns", insteadOf: ["moment"], why: "small" } },
  approved: {
    stripe: { for: "payments", license: "MIT" },
    "moment-range": { for: "date ranges", license: "Unlicense", peers: ["moment"] },
  },
});

async function problemsOf(dependencies: Readonly<Record<string, string>>): Promise<string[]> {
  using sample = await createSample({
    "reuse.json": map,
    "package.json": JSON.stringify({ dependencies }),
  });
  return (await checkReuse(await loadProject(sample.root))).map(({ problem }) => problem);
}

test("accepts blessed and approved packages", async () => {
  expect(await problemsOf({ "date-fns": "4.4.0", stripe: "^1.0.0" })).toEqual([]);
});

test("accepts a mapped alternative only next to the approved package that needs it", async () => {
  expect(await problemsOf({ moment: "2.30.1", "moment-range": "4.0.2" })).toEqual([]);
  expect(await problemsOf({ moment: "2.30.1" })).toHaveLength(1);
});

test("flags an approval nobody read a license for", async () => {
  using sample = await createSample({
    "reuse.json": '{ "problems": {}, "approved": { "x": { "for": "y", "license": " " } } }',
  });
  const [finding] = await checkReuse(await loadProject(sample.root));
  expect(finding?.problem).toContain("approved.x.license");
});

test("sees a duplicate through an alias", async () => {
  const problems = await problemsOf({ clock: "npm:moment@2.30.1" });
  expect(problems).toContain('moment duplicates "dates", which date-fns already covers');
});

test("refuses a package that skips the registry", async () => {
  const problems = await problemsOf({ stripe: "github:someone/stripe" });
  expect(problems).toContain(
    "stripe comes from github:someone/stripe, not from the package registry",
  );
});
