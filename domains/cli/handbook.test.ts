import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const tokensOf = (text: string): number => Buffer.byteLength(text) / 4;

test("routes to every rule and only to rules that exist, within the token budgets", () => {
  const router = readFileSync(`${root}/HANDBOOK.md`, "utf8");
  const routed = [...router.matchAll(/\(handbook\/([^)]+)\)/g)].map((match) => match[1] ?? "");
  const rules = readdirSync(`${root}/handbook`);
  const oversized = rules.filter(
    (rule) => tokensOf(readFileSync(`${root}/handbook/${rule}`, "utf8")) > 500,
  );
  expect(routed.sort()).toEqual(rules.sort());
  expect(oversized).toEqual([]);
  expect(tokensOf(router)).toBeLessThan(1500);
});
