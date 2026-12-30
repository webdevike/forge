# placement

## Purpose
Keeps every source file where the other checks can see it.

## Inputs
A loaded project.

## Outputs
- `checkPlacement`: findings for code outside domains, foreign languages, links and untested domains.

## Check
`bun test domains/placement`

## Depends on
- `project`: files and layout
- `sample`: projects for its tests
- `shell`: asks git which tracked files are ignored
- `syntax`: tells types from behavior
