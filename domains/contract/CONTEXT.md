# contract

## Purpose
Domain contracts: their shape, their truth against the code, and the map made from them.

## Inputs
A loaded project whose domains each have a `CONTEXT.md`.

## Outputs
- `checkContracts`: findings for missing, malformed or stale contracts and forbidden imports.
- `readContracts`: the parsed contracts.
- `Contract`: one parsed contract.
- `renderMap`: the text of `DOMAINS.md`.
- `writeMap`: writes that file.

## Check
`bun test domains/contract`

## Depends on
- `guardrail`: tells settings from data no domain owns
- `project`: files and domains
- `sample`: projects for its tests
- `syntax`: finds imports and exports
