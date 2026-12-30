# sample

## Purpose
Throwaway projects on disk for the tests of other domains.

## Inputs
File paths and their text; `forge.json` is filled in unless given.

## Outputs
- `createSample`: a new git repository in the temporary folder, deleted when it goes out of scope.
- `Sample`: its root, and how to write more files and commit.

## Check
`bun test domains/sample`

## Depends on
- `shell`: runs git
