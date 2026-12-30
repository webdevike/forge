# Guardrails

Guardrails are the files that decide what passes: tool settings, hooks, CI, thresholds, ignore lists, `forge.json`, `reuse.json`, `acceptance/`, `AGENTS.md` and all of `.forge/`. In `package.json`, `pyproject.toml` and `Cargo.toml`, everything except dependencies and version counts too.

- A guardrail change is its own change. If anything else is in the diff, `forge check` fails.
- The owner approves it. `.github/CODEOWNERS` asks for that review; turn on "Require review from Code Owners" for the main branch, because a local check cannot stand in for a person.
- The commit message says what the old rule got wrong, with the case that showed it.

When a rule blocks you, assume the rule is right and look for the design it is pushing you to. If it is still wrong, stop, leave the feature unfinished, and propose the rule change alone. Do not work around it: no silencing directive, no cast, no renamed file, no code moved to where the check does not look.

Tightening a rule follows the same path as loosening one.
