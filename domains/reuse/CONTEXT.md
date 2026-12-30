# reuse

## Purpose
Holds direct dependencies to the reuse map.

## Inputs
A loaded project with a `reuse.json`.

## Outputs
- `checkReuse`: findings for duplicate, unapproved, unpublished or home-made answers.

## Check
`bun test domains/reuse`

## Depends on
- `project`: reads manifests
- `sample`: projects for its tests
