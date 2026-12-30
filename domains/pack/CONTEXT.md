# pack

## Purpose
The outside tools each pack runs, and the versions it needs.

## Inputs
A loaded project and its contracts.

## Outputs
- `stepsFor`: the tool steps of a pack.
- `Step`: one named check.
- `requirementsFor`: tools that must be on the machine.
- `Requirement`: one tool and its minimum version.
- `toolFolders`: where project tools are installed.

## Check
`bun test domains/pack`

## Depends on
- `contract`: turns contracts into boundary rules
- `project`: root and layout
- `sample`: projects for its tests
- `shell`: runs the tools
