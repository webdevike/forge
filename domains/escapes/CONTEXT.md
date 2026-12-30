# escapes

## Purpose
Finds code that gets past the type checker, the boundary checks or the test run.

## Inputs
A loaded project.

## Outputs
- `checkEscapes`: findings for unchecked data and indexes, type claims, hidden loads, conditional tests and builds no check sees.

## Check
`bun test domains/escapes`

## Depends on
- `project`: files and which of them are tests
- `sample`: projects for its tests
- `syntax`: finds the escapes
