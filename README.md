# Forge

**Forge makes your codebase the guardrail for Claude Code, Codex, Cursor or any coding agent that can run a shell command.**

![A real Forge run: an agent reaches inside the money domain and adds a comment. Forge points to both lines. Restoring the public import makes the checks pass.](site/forge.svg)

[Full terminal transcript and patch](docs/media/session.txt) · [Asciinema recording](docs/media/forge.cast) · [Handbook](HANDBOOK.md)

The tests passed even with the wrong import. `forge check` still failed: `orders` reached into a private file in `money`. After the agent reverted the patch, three tests caught all 13 bugs Forge planted in the [sample](fixtures/bun-ts/domains).

## Quick start

On **macOS with Apple Silicon**, install [Bun 1.4.2+](https://bun.com/docs/installation), Git and, for this TypeScript example, [Node 22.12+](https://nodejs.org/). Set your Git identity so Forge can make the first commit.

```sh
git clone https://github.com/webdevike/forge.git
(cd forge && bun install --frozen-lockfile && bun link)
forge new bun-ts cart && cd cart && forge check
```

Keep the clone: `bun link` points `forge` at it. If your shell can't find `forge`, add the directory printed by `bun pm bin --global` to `PATH`. Run `forge doctor` to see which packs are ready.

Your new project has hooks, a GitHub Actions workflow and a copy of the engine and handbook in `.forge/`. There are **no sample features**. The first check reports that there are no domains yet. To try the demo's two domains, run this from `cart/`:

```sh
cp -R ../forge/fixtures/bun-ts/domains .
forge map
forge check
```

## Give the agent a map

Point the agent at the project's `AGENTS.md`. Try this on the sample:

> Read `AGENTS.md`. Find the domain that owns order totals. Add a discount to each order line, using the existing money operations. Update the contract, run `forge map`, then run `forge check` and follow each `fix:` line. Stop if a guardrail needs to change.

`DOMAINS.md` is the index. Each business area keeps its code, tests and a small [CONTEXT.md](fixtures/bun-ts/domains/orders/CONTEXT.md) together. That contract says what the domain does, what goes in and comes out, how to test it and which other domains it can call. This is the idea behind **ICM** here: start with the index and load only the context for the work at hand.

`forge map` rebuilds the index from those contracts. `forge check` compares the declared exports and dependencies with the code. If `money` stops exporting `addMoney`, editing the map by hand won't make the check pass.

## What Forge catches

Coding agents write code quickly. Over a few changes, a helper gets copied, an old export goes unused, or a test checks the same thing as the one above it. The [handbook](HANDBOOK.md) explains the rules. The CLI reports a file, a problem and a `fix:` line.

| Rule | Example |
| --- | --- |
| [Respect domain boundaries](handbook/dependency-boundaries.md) | Import from `../money/index.ts`, not `../money/money.ts`. Declare `money` in the `orders` contract. |
| [Reuse what exists](handbook/reuse-map.md) | The Bun pack maps HTTP requests to `fetch`. Adding `axios` fails. Forge also checks for copied blocks, dead code and unused packages. |
| [Put intent in code](handbook/no-comments.md) | Replace a comment about matching currencies with a currency check and a test named for the error. Explanatory comments and docstrings fail. |
| [Check values at the boundary](handbook/honest-types.md) | Validate a JSON response instead of casting it to `Order`. Handle a missing item instead of assuming the index exists. |
| [Show what each test catches](handbook/tests-earn-their-place.md) | If `quantity * price` becomes `quantity + price`, does a test fail? A test in a touched file must catch a planted bug the others miss. |
| [Keep changes to the rules separate](handbook/guardrails.md) | A feature can't lower the mutation threshold or loosen lint settings in the same diff. Propose that change on its own. |

A surviving mutation can reveal a weak assertion or a change nobody can observe. If a useful test fails the uniqueness rule, [show the bug the mutation tool missed](handbook/tests-earn-their-place.md). Don't distort the test to raise a score.

## Pick a pack

Each pack starts a new project without choosing an app framework. All use Bun to run Forge and jscpd to find copies. The pack guides list pinned versions, requirements and tradeoffs.

| Pack | Style, types and boundaries | Unused code and dependencies | Tests and mutation | Git hooks |
| --- | --- | --- | --- | --- |
| [bun-ts](packs/bun-ts/README.md) | Pinned Bun 1.5.0 `fmt`, `lint`, `check`; dependency-cruiser | Knip | `bun test` (including Effect), Stryker | Lefthook |
| [python](packs/python/README.md) | Python 3.14, uv, Ruff, Pyright strict, import-linter | Vulture, deptry | pytest, mutmut | pre-commit |
| [rust](packs/rust/README.md) | One crate per domain, rustfmt, Clippy, cargo-deny | Compiler lints, cargo-machete | `cargo test`, cargo-mutants | Lefthook |

## When checks run

| When | Command | Scope |
| --- | --- | --- |
| Before commit and push | `forge check --fast` | All checks except mutation, including ordinary tests. |
| On demand, on pull requests and on pushes to `main` in CI | `forge check` | Fast checks first, then mutation in changed domains. A guardrail change triggers all domains. |
| Nightly in the generated workflow, or on demand | `forge check --full` | Mutation across every domain. |
| While fixing a finding | `forge check --only guardrails,contracts` | Just the named steps, without mutation. |

Forge compares branches from their common base and includes uncommitted files. Set `FORGE_BASE` to choose another base. For teammates without the Forge clone, `bun .forge/forge.js doctor --fix` installs project tools and hooks. Run `bun .forge/forge.js check` from there.

For owner review, add `--owner @your-github-name` to `forge new` and enable **Require review from Code Owners** on the protected branch. The generated pull request workflow uses the base branch's engine to judge guardrail changes. A local hook can't grant approval.

### Optional remote mutation

Mutation runs locally by default. To offload it for one run, use `FORGE_MUTATION_HOST=builder forge check` with a trusted SSH alias. For all projects on a machine, set `~/.config/forge/machine.json`:

```json
{ "mutationHost": "builder", "scratch": "~/.cache/forge/mutation" }
```

The host needs the same OS and architecture, noninteractive SSH, rsync, Git, Bun and the pack's tools. Forge copies the working tree, including `node_modules` but excluding other ignored files, then runs mutation there and judges the results locally. Use a dedicated scratch directory. Runs sharing it take turns. A busy host can skew results through timeouts.

If the host is unavailable or the run fails, the check fails. Set `FORGE_MUTATION_HOST=` to run locally again.

## Why not just a lint config?

A linter can ban an import path. Forge uses the same domain contract the agent read to decide which imports are allowed, checks that the map is current, and rejects a feature that quietly changes the rules. A test runner can report green even when two tests prove the same thing. Forge changes the implementation and checks which tests notice.

If you only want formatting and linting in an existing project, a plain config is simpler. Forge is for teams willing to start with domain contracts, a no-comments rule and a mutation budget. People still decide what to build and whether it works. The handbook calls for a [separate acceptance review](handbook/locked-acceptance.md).

## Roadmap

- Exercise each generated workflow on GitHub from a fresh project.
- Make mutation results more reliable on busy hosts and cover more cases where distinct tests look identical.
- Measure checks on larger projects, especially Rust workspaces where each mutation requires a build.

## Contributing

Start with [Forge's own domain map](DOMAINS.md). From the Forge clone after `bun install --frozen-lockfile`:

```sh
bun install --cwd .forge --frozen-lockfile
bun domains/cli/main.ts check --fast
bun violations/run.ts bun-ts
```

Use `python` or `rust` for another pack, or omit the pack to run all three. A new check needs a [violation](violations/) that fails with an actionable fix. Include an honest change that should still pass.

To update a generated project's engine from the Forge clone, run `bun build domains/cli/main.ts --target bun --external web-tree-sitter --outfile ../cart/.forge/forge.js`. Submit that guardrail change separately.

## License

[MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option. Choose your own license for the project you build.
