# Forge

The repository behind the `forge` command: a handbook, language packs and custom checks. It follows its own handbook.

## Start
1. `bun install --frozen-lockfile` and `bun install --cwd .forge --frozen-lockfile` once per clone.
2. Read `DOMAINS.md`, then the `CONTEXT.md` of the domain you will change.
3. Read `HANDBOOK.md` before your first change here.

## Where things live
| Path | One job |
| --- | --- |
| `domains/` | the command and its checks |
| `handbook/` | one rule per file, routed by `HANDBOOK.md`; copied into every new project |
| `packs/<pack>/README.md` | tools, versions and why |
| `packs/<pack>/template/` | what a new project starts from; `__name__` and `__module__` are filled in |
| `fixtures/<pack>/` | two sample domains laid over a new project by the suite |
| `violations/` | breaks each rule on purpose and expects `forge check` to object |

## Finish
- `bun domains/cli/main.ts check --fast` and `bun violations/run.ts` must pass.
- A new check comes with a violation it catches.
- Changing a tool version: update the template, its lockfile and the pack README together.
