# bun-ts pack

TypeScript on Bun. Domains live in `domains/<domain>/` with `index.ts` as the only door.

| Step | Tool | Version |
| --- | --- | --- |
| `style` | `bun fmt`, then `bun lint` with the rules that need types | Bun 1.5.0 |
| `types` | `bun check` (follows TypeScript 7.1), strict with unchecked-index and exact-optional rules | Bun 1.5.0 |
| `boundaries` | dependency-cruiser, rules generated from the contracts on every run | 18.9.1 |
| `unused` | knip, once with tests and once without | 6.59.0 |
| `copies` | jscpd, also with names changed | 5.5.0 |
| `tests` | `bun test`, for `bun:test` and for Effect tests from `@effect/vitest`; a skipped test fails | Bun 1.5.0 |
| `mutation` | Stryker with `@hughescr/stryker-bun-runner` | 10.3.0, 1.9.0 |
| git hooks | lefthook | 2.3.3 |
| syntax trees for Forge's checks | web-tree-sitter and grammars | 0.27.3 |

Needs git, Bun 1.4.2 or later to start Forge, and Node 22.12 or later (Stryker, knip and dependency-cruiser run on Node). The checks do not use that Bun: `.forge/package.json` pins Bun 1.5.0, and every step runs `.forge/node_modules/.bin/bun`.

## Choices

- **Tools live in `.forge/package.json`**, not in the project's own manifest, so a feature cannot touch a tool version and the project's dependency list stays about the product.
- **A community Stryker runner.** Stryker has no official `bun test` runner. This one is Apache-2.0, maintained, supports Stryker 10, and reports which tests kill each mutant, which the test budget needs.
- **Effect tests may use `@effect/vitest`; every other test uses `bun:test`.** `it.effect`, `layer` and, in Effect 3, `it.scoped` run, provide and scope an Effect, which `bun:test` cannot. `bun test` and Stryker run them unchanged, so a test that proves nothing is still refused. `effect` itself still needs its own approval in `reuse.json`. `vitest` is accepted only as the peer of `@effect/vitest`; nothing imports it. With Bun 1.5.0:
  - on Effect 4 use `@effect/vitest` 4.2.2 or later: 4.2.0 stops on import when `CI=true`;
  - write `layer(...)("name", (it) => ...)`; the form without a name does not load;
  - use `it.effect.each`, not `it.each`, and `expect`, not `assert`: those two do not load either;
  - `bun lint` does not look for conditional `expect` calls or repeated titles inside `it.effect`.
- **No Stryker type checker.** It slows every run, and a mutant that would not compile is still killed or not by a test.
- **Bun's own formatter, linter and type checker replace Biome and `tsc`.** One pinned binary instead of three tools. `bunfig.toml` holds the format, `.oxlintrc.json` the lint rules, `tsconfig.json` the types.
- **Bun is pinned in the toolbox, not on the machine**, so `forge check` gives the same answer whichever Bun a teammate has. It costs about 130 MB per project.
- **dependency-cruiser stays.** `bun lint` has `import/no-restricted-paths` and `import/no-cycle`, but they skip cycles made of `import type`, and the paths in `import("...").Type`, `/// <reference path>` and template strings. The suite holds a type-only cycle to show it.
- **`typescript` stays in the toolbox** only because dependency-cruiser reads TypeScript with it. Without it, dependency-cruiser sees no imports and passes everything.
- **Biome rules with no twin in `bun lint`:** cognitive complexity became `complexity` 12 plus `max-depth` 4; the ban on variables without a type or value became `no-restricted-syntax` patterns; the license check on imported packages is gone (it stayed silent on a made-up license when tried), so the license recorded in `reuse.json` is the only one.
- **`max-lines-per-function` is 62** because it counts the first and last line of the function, which Biome did not.
- **`import/no-unresolved` is off** because next to an oxlint config it does not know `bun:test`. `bun check` and dependency-cruiser report imports that do not resolve.
- **`noPropertyAccessFromIndexSignature` is off** because `dot-notation` asks for the opposite style; unchecked access still fails through `noUncheckedIndexedAccess`.
