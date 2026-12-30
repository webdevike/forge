# guardrail

## Purpose
Keeps guardrail changes apart from every other change.

## Inputs
A project and the change being judged.

## Outputs
- `checkGuardrails`: findings when a guardrail changed with other files, and the guardrail files touched.
- `isGuardrailFile`: whether a path decides what passes.
- `GuardrailResult`: both of those.

## Check
`bun test domains/guardrail`

## Depends on
- `project`: the change and its old files
- `sample`: projects for its tests
