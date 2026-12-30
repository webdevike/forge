# __name__

Python, built from domains. The repository checks your work and tells you how to fix it.

## Start
1. `bun .forge/forge.js doctor --fix` once per clone: tools, packages, git hooks.
2. Read `DOMAINS.md`, then the `CONTEXT.md` of the domain you will change.
3. Read `.forge/HANDBOOK.md` before your first change here.

## Work
- Code lives in `src/__module__/<domain>/`: `__init__.py` with `__all__` (what others may import), code, `test_*.py`, `CONTEXT.md`. A domain that starts a process also has a thin `__main__.py`.
- New domain: make the folder, write its `CONTEXT.md` (`.forge/handbook/domain-contract.md`), then run `bun .forge/forge.js map`.
- Before writing a helper or adding a package, read `reuse.json`.
- No comments. No code for cases nobody has met. No test that repeats another.

## Finish
- `bun .forge/forge.js check --fast` must pass; the git hooks run it before each commit and push. Each failure ends with a `fix:` line; do that. Without `--fast` it also runs mutation testing: use that when you want proof that your tests catch bugs. It runs nightly by itself.
- Do not change a guardrail to pass (`.forge/handbook/guardrails.md`). Propose it alone and stop.
- You do not decide that it is done; a separate judge does (`.forge/handbook/locked-acceptance.md`).
