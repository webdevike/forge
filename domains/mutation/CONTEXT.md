# mutation

## Purpose
Decides from planted bugs whether tests and code earn their place.

## Inputs
A project, the change, and the domains to mutate. `~/.config/forge/machine.json` or `FORGE_MUTATION_HOST` names the host.

## Outputs
- `judgeMutation`: findings for idle tests and untested code.
- `Judgement`: findings and a summary.
- `KillMatrix`: which test caught which planted bug.
- `Mutant`: one planted bug.
- `TestCase`: one test.
- `MutationRun`: what to mutate.
- `runStryker`: the matrix for TypeScript.
- `runMutmut`: the matrix for Python.
- `runCargoMutants`: the matrix for Rust.
- `findMutationHost`: the machine that runs mutation for this one, if one is set; throws when `machine.json` is wrong.
- `MutationHost`: its address and scratch folder.
- `runOnHost`: copies the repository there and brings back the matrix; throws when the machine or its run fails.

## Check
`bun test domains/mutation`

## Depends on
- `project`: change and settings
- `sample`: projects for its tests
- `shell`: runs the mutation tools
- `syntax`: finds bugs the tools do not plant
