# python pack

Python 3.14 with uv. Domains live in `src/<package>/<domain>/` with `__init__.py` and its `__all__` as the only door.

| Step | Tool | Version |
| --- | --- | --- |
| `lockfile` | uv | 0.14.0 in CI, 0.12 or later locally |
| `style` | Ruff, every rule group but five | 0.17.8 |
| `types` | Pyright strict, also inside branches for other systems, `# type: ignore` disabled | 1.1.414 |
| `boundaries` | import-linter, contracts generated from the domain contracts on every run | 2.18 |
| `unused` | deptry for dependencies, vulture for code | 0.25.1, 2.16 |
| `copies` | jscpd, also with names changed | 5.5.0 |
| `tests` | pytest | 9.2.0 |
| `mutation` | mutmut | 3.10.0 |
| git hooks | pre-commit | 4.7.0 |
| syntax trees for Forge's checks | web-tree-sitter and grammars | 0.27.3 |

Needs git, Bun (runs Forge, Pyright and jscpd) and uv.

## Choices

- **vulture is added** because Ruff finds unused imports and variables but not functions nobody calls. jscpd's own dead-code mode was tried first and missed a function in a module that exports a name equal to its own.
- **Ruff groups left out:** `D` (docstrings, which this handbook forbids), `COM812` (fights the formatter), `CPY` (license headers are optional), `EM` and `TRY003` (message style), `TC` (type-only import blocks add noise, not safety).
- **mutmut's kill list is Forge's own.** mutmut 3.10.0 stops at the first failing test. Forge reruns the tests for each killed mutant to learn every test that catches it.
- **mutmut 3.10.0 leaves gaps**: decorated functions (properties included), lambdas outside functions, `except` blocks and the limits on pydantic fields. Forge plants its own bugs there. Other module-level code is not mutated, so keep logic in functions.
- **Two kinds of mutant are off** because no test can tell them apart: a text in another letter case, and the `encoding=` argument.
- **vulture knows pydantic's hooks and enum members.** Members are listed from the code on every run, since looking one up by value names none of them.
- **`name[key]` is refused in product code** for every key that is not a literal string. It is stricter than Python habit and matches the other two packs.
