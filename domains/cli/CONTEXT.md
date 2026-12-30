# cli

## Purpose
The `forge` command.

## Inputs
Command-line words and the folder it runs in.

## Outputs
- `runCli`: the exit code; findings and errors are printed.

## Check
`bun test domains/cli`

## Depends on
- `comments`: a check step
- `contract`: a check step, and the map
- `escapes`: a check step
- `guardrail`: a check step
- `mutation`: the last check step
- `pack`: tool steps and requirements
- `placement`: a check step
- `project`: loads what is checked
- `reuse`: a check step
- `sample`: projects for its tests
- `shell`: sets up new projects
