# project

## Purpose
What is being checked: settings, files, domains and the change since the base branch.

## Inputs
The root folder of a project with a `forge.json`.

## Outputs
- `loadProject`: the project; throws when `forge.json` is missing or wrong.
- `Project`: settings, files and domains.
- `ForgeConfig`: the contents of `forge.json`.
- `PackId`: a pack name.
- `packIds`: every pack name.
- `domainOf`: the domain a file belongs to.
- `Layout`: where a pack keeps its files.
- `layoutOf`: the layout of a pack.
- `isTestFile`: whether a path is a test.
- `Change`: files changed since the base, and their old text.
- `resolveChange`: the change being judged.
- `readCrates`: the crates of a Rust workspace and what each depends on.
- `Crate`: one of them.
- `Finding`: where, what is wrong, and the fix.

## Check
`bun test domains/project`

## Depends on
- `sample`: projects for its tests
- `shell`: lists files and changes through git
