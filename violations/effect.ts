import type { Sandbox } from "./violation.ts";

export const RATES_TEST = "domains/rates/find-rate.test.ts";

const FIND_RATE = `import { Context, Data, Effect } from "effect";

export class UnknownCurrency extends Data.TaggedError("UnknownCurrency")<{
  readonly currency: string;
}> {}

export class RateTable extends Context.Service<RateTable, ReadonlyMap<string, number>>()(
  "RateTable",
) {}

export function findRate(
  currency: string,
): Effect.Effect<number, UnknownCurrency, RateTable> {
  return Effect.flatMap(RateTable, (table) => {
    const rate = table.get(currency);
    return rate === undefined
      ? Effect.fail(new UnknownCurrency({ currency }))
      : Effect.succeed(rate);
  });
}
`;

const FIND_RATE_TEST = `import { expect, it, layer } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { findRate, RateTable } from "./index.ts";

const rates = new Map([["EUR", 1.1]]);

it.effect("names the currency it has no rate for", () =>
  Effect.gen(function* () {
    const error = yield* Effect.flip(findRate("GBP"));
    expect(error).toMatchObject({ _tag: "UnknownCurrency", currency: "GBP" });
  }).pipe(Effect.provideService(RateTable, rates)),
);

layer(Layer.succeed(RateTable, rates))("with a table", (it) => {
  it.effect("finds the rate of a currency", () =>
    Effect.gen(function* () {
      expect(yield* findRate("EUR")).toBe(1.1);
    }),
  );
});
`;

const CONTRACT = `# rates

## Purpose
Knows what a currency is worth.

## Inputs
- none

## Outputs
- \`findRate\`: the rate of a currency.
- \`RateTable\`: the rates to look in.
- \`UnknownCurrency\`: the failure when a currency has no rate.

## Check
\`bun test domains/rates\`

## Depends on
- none
`;

export async function addEffectDomain({ git, replace, run, write }: Sandbox): Promise<void> {
  replace(
    "reuse.json",
    '"approved": {',
    '"approved": {\n    "effect": {\n      "for": "the runtime the domains are written in",\n      "license": "MIT"\n    },',
  );
  await git("commit", "--quiet", "--all", "--message", "chore: approve effect");
  await git("branch", "--force", "main");
  await run("bun", "add", "--exact", "effect@4.2.2");
  await run("bun", "add", "--exact", "--dev", "@effect/vitest@4.2.2");
  write(
    "domains/rates/index.ts",
    'export { findRate, RateTable, UnknownCurrency } from "./find-rate.ts";\n',
  );
  write("domains/rates/find-rate.ts", FIND_RATE);
  write(RATES_TEST, FIND_RATE_TEST);
  write("domains/rates/CONTEXT.md", CONTRACT);
  await run(".forge/node_modules/.bin/bun", "fmt", "--no-script", "domains/rates");
  await run("bun", ".forge/forge.js", "map");
}
