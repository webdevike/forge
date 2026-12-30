import { addEffectDomain, RATES_TEST } from "./effect.ts";
import type { Violation } from "./violation.ts";

const ORDER_TOTAL = "domains/orders/order-total.ts";
const ORDER_TEST = "domains/orders/order-total.test.ts";
const MONEY = "domains/money/money.ts";
const MONEY_TEST = "domains/money/money.test.ts";

const FREE_SHIPPING = `
export function shippingFee(total: Money): Money {
  return total.cents >= 5000 ? { ...total, cents: 0 } : { ...total, cents: 499 };
}
`;

const UNAWAITED_SAVE = `
export function saveTotal(total: Money): void {
  Bun.write("total.json", JSON.stringify(total));
}
`;

const effectTest = (name: string, step: string, says: RegExp, code: string): Violation => ({
  name: `an Effect test ${name}`,
  step,
  says,
  apply: async (sandbox) => {
    await addEffectDomain(sandbox);
    await sandbox.git("add", "--all");
    await sandbox.git("commit", "--quiet", "--message", "feat: add rates");
    await sandbox.git("branch", "--force", "main");
    sandbox.append(RATES_TEST, `\n${code}\n`);
  },
});

const effectViolations: readonly Violation[] = [
  effectTest(
    "that asserts nothing",
    "mutation",
    /this test catches no deliberate bug: it\.effect\("starts"/,
    'it.effect("starts", () => Effect.void);\nit.live("stops", () => Effect.void);',
  ),
  effectTest(
    "that repeats another",
    "mutation",
    /only bugs other tests already catch: it\.effect\("knows the euro"/,
    `it.effect("knows the euro", () =>
  Effect.gen(function* () {
    expect(yield* findRate("EUR")).toBe(1.1);
  }).pipe(Effect.provideService(RateTable, rates)),
);`,
  ),
  effectTest(
    "whose Effect fails",
    "tests",
    /names the pound/,
    `it.effect("names the pound", () =>
  findRate("GBP").pipe(Effect.provideService(RateTable, rates)),
);`,
  ),
  effectTest(
    "switched off by a word",
    "escapes",
    /switched off, or runs only on some condition: it\.effect\.skip/,
    'it.effect.skip("starts", () => Effect.void);',
  ),
  effectTest(
    "switched off by an option",
    "escapes",
    /switched off, or runs only on some condition: it\.effect\("starts"/,
    'it.effect("starts", () => Effect.void, { fails: true });',
  ),
  effectTest(
    "that skips itself while it runs",
    "tests",
    /1 skip/,
    'it.effect("starts", (test) => Effect.sync(() => test.skip()));',
  ),
  {
    name: "a plain test from @effect/vitest that asserts only sometimes",
    step: "style",
    says: /vitest\(no-conditional-expect\)/,
    apply: async (sandbox) => {
      await addEffectDomain(sandbox);
      sandbox.append(
        RATES_TEST,
        '\nit("holds a rate", () => {\n  if (rates.size > 1) {\n    expect(rates.size).toBe(2);\n  }\n});\n',
      );
    },
  },
  {
    name: "a test written for plain Vitest",
    step: "placement",
    says: /tests written for plain Vitest/,
    apply: ({ replace }) => replace(MONEY_TEST, '"bun:test"', '"vitest"'),
  },
  {
    name: "Vitest without @effect/vitest",
    step: "reuse",
    says: /vitest duplicates "test running", which bun:test already covers/,
    apply: async ({ run }) => {
      await run("bun", "add", "--exact", "--dev", "vitest@5.1.2");
    },
  },
  {
    name: "an Effect test in product code",
    step: "placement",
    says: /find-rate\.ts:1\n {4}product code holds a test/,
    apply: async (sandbox) => {
      await addEffectDomain(sandbox);
      sandbox.replace(
        "domains/rates/find-rate.ts",
        "import {",
        'import { it } from "@effect/vitest";\nimport {',
      );
    },
  },
];

export const bunTsViolations: readonly Violation[] = [
  ...effectViolations,
  {
    name: "a comment",
    step: "comments",
    says: /order-total\.ts:\d+\n {4}comment: \/\/ sums/,
    apply: ({ append }) => append(ORDER_TOTAL, "// sums the lines\n"),
  },
  {
    name: "an import across a forbidden domain edge",
    step: "contracts",
    says: /money may not depend on orders/,
    apply: ({ replace }) =>
      replace(
        MONEY,
        "export interface Money",
        'export type { OrderLine } from "../orders/index.ts";\n\nexport interface Money',
      ),
  },
  {
    name: "a deep import past a domain's entry file",
    step: "boundaries",
    says: /import-domains-through-index/,
    apply: ({ replace }) => replace(ORDER_TOTAL, "../money/index.ts", "../money/money.ts"),
  },
  {
    name: "a cycle made of types only",
    step: "boundaries",
    says: /no-cycles/,
    apply: ({ replace, write }) => {
      replace(
        ORDER_TOTAL,
        "export interface OrderLine {",
        'import type { OrderNote } from "./order-note.ts";\n\nexport interface OrderLine {\n  readonly note?: OrderNote;',
      );
      write(
        "domains/orders/order-note.ts",
        'import type { OrderLine } from "./order-total.ts";\n\nexport interface OrderNote {\n  readonly line: OrderLine;\n}\n',
      );
    },
  },
  {
    name: "code nobody formatted",
    step: "style",
    says: /bun fmt\n {4}domains\/orders\/order-total\.ts/,
    apply: ({ replace }) => replace(ORDER_TOTAL, "{ cents: 0, currency }", "{cents:0, currency}"),
  },
  {
    name: "a promise nobody awaits",
    step: "style",
    says: /no-floating-promises/,
    apply: ({ append }) => append(ORDER_TOTAL, UNAWAITED_SAVE),
  },
  {
    name: "a lint error recorded as known instead of fixed",
    step: "guardrails",
    says: /oxlint-suppressions\.json\n {4}a guardrail changed together with/,
    apply: async ({ append, run }) => {
      append(ORDER_TOTAL, UNAWAITED_SAVE);
      await run(".forge/node_modules/.bin/bun", "lint", "--suppress-all");
    },
  },
  {
    name: "a missing CONTEXT.md",
    step: "contracts",
    says: /domain money has no contract/,
    apply: ({ remove }) => remove("domains/money/CONTEXT.md"),
  },
  {
    name: "a stale CONTEXT.md (dependency nobody imports)",
    step: "contracts",
    says: /stale: depends on orders but no file imports it/,
    apply: ({ replace }) => replace("domains/money/CONTEXT.md", "- none", "- `orders`: totals"),
  },
  {
    name: "a stale CONTEXT.md (output that is gone)",
    step: "contracts",
    says: /"Outputs" lists subtractMoney/,
    apply: ({ replace }) =>
      replace(
        "domains/money/CONTEXT.md",
        "- `addMoney`",
        "- `subtractMoney`: the difference.\n- `addMoney`",
      ),
  },
  {
    name: "a dependency duplicating the reuse map",
    step: "reuse",
    says: /dayjs duplicates "dates and times", which date-fns already covers/,
    apply: async ({ write, run }) => {
      await run("bun", "add", "--exact", "dayjs");
      write(
        "domains/orders/due.ts",
        'import dayjs from "dayjs";\n\nexport const due = (from: string): string => dayjs(from).add(1, "day").format();\n',
      );
    },
  },
  {
    name: "a dependency nobody approved",
    step: "reuse",
    says: /left-pad is not in reuse\.json/,
    apply: async ({ run }) => {
      await run("bun", "add", "--exact", "left-pad");
    },
  },
  {
    name: "a copy-pasted block",
    step: "copies",
    says: /the same block, names aside/,
    apply: ({ write }) =>
      write(
        "domains/orders/refund-total.ts",
        `import { addMoney, type Money } from "../money/index.ts";
import type { OrderLine } from "./order-total.ts";

export function refundTotal(items: readonly OrderLine[], currency: string): Money {
  let refund: Money = { cents: 0, currency };
  for (const { unitPrice, quantity } of items) {
    refund = addMoney(refund, { ...unitPrice, cents: unitPrice.cents * quantity });
  }
  return refund;
}
`,
      ),
  },
  {
    name: "an unused export",
    step: "unused",
    says: /shippingFee/,
    apply: ({ append }) => append(ORDER_TOTAL, FREE_SHIPPING),
  },
  {
    name: "an unused dependency",
    step: "unused",
    says: /Unused dependencies[\s\S]*zod/,
    apply: async ({ run }) => {
      await run("bun", "add", "--exact", "zod");
    },
  },
  {
    name: "a test that kills no mutant of its own",
    step: "mutation",
    says: /this test catches only bugs other tests already catch: test\("adds more cents"/,
    apply: ({ append }) =>
      append(
        MONEY_TEST,
        `
test("adds more cents", () => {
  const sum = addMoney({ cents: 1, currency: "EUR" }, { cents: 2, currency: "EUR" });
  expect(sum.cents).toBe(3);
});
`,
      ),
  },
  {
    name: "an edge case nobody met, with no test",
    step: "mutation",
    says: /order-total\.ts\n {4}tests miss/,
    apply: ({ replace }) =>
      replace(
        ORDER_TOTAL,
        "  let total: Money",
        '  if (currency.length !== 3) {\n    throw new RangeError("unknown currency");\n  }\n  let total: Money',
      ),
  },
  {
    name: "a lint config loosened together with a feature",
    step: "guardrails",
    says: /\.oxlintrc\.json\n {4}a guardrail changed together with domains\/money/,
    apply: ({ replace }) => {
      replace(".oxlintrc.json", 'no-explicit-any": "error"', 'no-explicit-any": "off"');
      replace(MONEY, "cannot add", "will not add");
      replace(MONEY_TEST, "cannot add", "will not add");
    },
  },
  {
    name: "a guardrail loosened in one commit and used in the next",
    step: "guardrails",
    says: /forge\.json\n {4}a guardrail changed together with/,
    apply: async ({ replace, git }) => {
      replace("forge.json", "80", "10");
      await git("commit", "--quiet", "--all", "--message", "chore: tune");
      replace(MONEY, "cannot add", "will not add");
      replace(MONEY_TEST, "cannot add", "will not add");
    },
  },
  {
    name: "a type error",
    step: "types",
    says: /TS2322/,
    apply: ({ replace }) =>
      replace(ORDER_TOTAL, "{ cents: 0, currency }", '{ cents: "0", currency }'),
  },
  {
    name: "an unchecked index",
    step: "types",
    says: /TS2532/,
    apply: ({ append, replace }) => {
      append(
        ORDER_TOTAL,
        "\nexport function firstQuantity(lines: readonly OrderLine[]): number {\n  return lines[0].quantity;\n}\n",
      );
      replace(ORDER_TEST, "import { orderTotal }", "import { firstQuantity, orderTotal }");
    },
  },
];
