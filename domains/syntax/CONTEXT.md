# syntax

## Purpose
Facts about one source file, read from its syntax tree.

## Inputs
A path, whose extension picks the grammar, and the text of the file.

## Outputs
- `readSyntax`: comments, imports, exports, ways past the type checker and bugs worth planting; empty for unknown file types.
- `Syntax`: those facts.
- `ImportReference`: one import.
- `Escape`: one way past the checks.
- `EscapeRule`: its kind.
- `Definition`: one top-level function.
- `PlantableBug`: one edit that should make a test fail.
- `Located`: text with its line.

## Check
`bun test domains/syntax`

## Depends on
- none
