# Domain contract

A domain is one folder that holds everything about one business idea: code, settings, contract and tests. Its `CONTEXT.md` is all a caller needs to read.

```markdown
# orders

## Purpose
One sentence: the idea this domain owns.

## Inputs
What callers hand in, and what must already be true about it.

## Outputs
- `orderTotal`: what the caller gets, and how it fails.

## Check
`bun test domains/orders`

## Depends on
- `money`: why this domain needs it
```

- The five sections come in this order, and none is empty. Write `- none` when there is nothing.
- **Outputs** lists every name the entry file exports, and only those. Something must use each one: another domain, a test or the main file.
- A name in backticks must exist in the domain's code or tests, so "throws `RangeError`" has to be real.
- **Check** names the pack's test command for this one domain: `bun test domains/<domain>`, `uv run pytest src/<package>/<domain>` or `cargo test --package <domain>`.
- **Depends on** lists every domain the code imports, and only those.
- The file stays under 400 tokens. A longer one means the domain does two jobs.
- `DOMAINS.md` is generated from the contracts by `forge map`. Never edit it.

Split by business idea (`orders`, `pricing`), never by technical layer: the check refuses names like `utils`, `services` and `types`. Data files live in the domain that uses them. Start-up code is a domain too, usually `app`. Its main file only reads inputs, calls tested code and prints: no branches, loops or arithmetic, because no test reaches it.

`forge check` reports a missing contract, a stale line in either direction, a path that no longer exists and an outdated map.
