# Reuse map

`reuse.json` names the one answer to each common problem, so nobody writes or installs a second.

```json
{
  "problems": {
    "retries": { "use": "p-retry", "insteadOf": ["async-retry"], "homemade": ["retry"], "why": "small, maintained" }
  },
  "approved": {
    "stripe": { "for": "card payments", "license": "MIT" }
  }
}
```

- `use` is a package, or `built-in: ...` when the language already does it.
- `insteadOf` lists known alternatives. Installing one fails the check, which names the blessed answer.
- `homemade` lists file and folder names that give away a hand-written answer. A file with such a name must use the blessed package.
- `approved` lists packages that solve a problem nobody mapped, with the license someone read.
- `peers` of an approved package lists what it needs beside it. Those pass only while that package is installed, even when `insteadOf` names them.
- A direct dependency in neither place fails the check.

Look here before writing a helper. A hand-written retry loop, date parser or argument parser is a bug even when it works.

Reuse inside the project follows the same idea: one owner domain per idea, everyone else imports it. Copied blocks fail the `copies` check even with names changed. Two pieces of code that look alike but change for different reasons are not duplicates; keep them apart by giving each its own shape.

`reuse.json` is a guardrail: change it alone (`guardrails.md`).
