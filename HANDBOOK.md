# Handbook

How code gets built here. The repository enforces most of this: run `forge check` and do what its `fix:` lines say. Open a rule file only when you touch its subject or a check names it.

## Every change

1. Read `DOMAINS.md`, then the `CONTEXT.md` of the domain you will change. Nothing else is needed up front.
2. Look for what exists: the domain's outputs, `reuse.json`, then the language's standard library. Write new code last.
3. Make the smallest change that does what was asked. Leave out options, fallbacks and cases nobody has met.
4. Update the contract when inputs, outputs or dependencies changed, then run `forge map`.
5. Run `forge check` until it passes. Never edit a guardrail to get there.

## Rules

| Rule | Read it when | Enforced by |
| --- | --- | --- |
| [Domain contract](handbook/domain-contract.md) | adding or changing a domain | `contracts`, `placement` |
| [Honest types](handbook/honest-types.md) | data comes from outside, or an item may be missing | `types`, `escapes` |
| [Dependency boundaries](handbook/dependency-boundaries.md) | one domain needs another | `contracts`, `boundaries` |
| [Reuse map](handbook/reuse-map.md) | solving a common problem | `reuse`, `copies`, `unused` |
| [Adding a dependency](handbook/adding-a-dependency.md) | nothing mapped fits | `reuse` |
| [No comments](handbook/no-comments.md) | you want to explain code | `comments` |
| [Edge cases need evidence](handbook/edge-cases-need-evidence.md) | you are about to handle a "what if" | the reviewer |
| [Tests earn their place](handbook/tests-earn-their-place.md) | writing or changing a test | `mutation` |
| [Locked acceptance](handbook/locked-acceptance.md) | starting or judging a feature | `guardrails`, a separate judge |
| [A check must fail first](handbook/checks-must-fail-first.md) | writing any test, rule or proof | the violation suite, the reviewer |
| [Guardrails](handbook/guardrails.md) | a rule seems wrong | `guardrails` |
| [Escaped bugs](handbook/escaped-bugs.md) | a bug got past the checks | the reviewer |
| [Staged builds](handbook/staged-builds.md) | planning anything larger than one change | the plan |
| [Taste](handbook/taste.md) | the answer depends on how it looks, sounds or reads | the owner |

## Who decides

The builder decides how. The owner decides what, approves guardrail changes and settles taste. A separate judge, on a different model than the builder, decides whether it is done.

## Budgets

This file stays under 1,500 tokens, a rule file under 500, a domain contract under 400 (tokens = bytes / 4). When one outgrows its budget, split the subject; do not raise the number.
