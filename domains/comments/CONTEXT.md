# comments

## Purpose
Finds comments, disguised comments and directives that silence a check.

## Inputs
A loaded project.

## Outputs
- `checkComments`: one finding per comment.

## Check
`bun test domains/comments`

## Depends on
- `project`: files and approved directives
- `sample`: projects for its tests
- `syntax`: finds the comments
