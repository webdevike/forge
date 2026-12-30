# shell

## Purpose
Runs other programs and git.

## Inputs
A command as a list of words, a folder to run it in, and folders to search before PATH.

## Outputs
- `runCommand`: exit code and output; a missing program is exit code 127, not an exception.
- `runInOrder`: the same with both output streams in the order they were written, stopped after a time limit.
- `CommandOptions`: where and how to run.
- `CommandResult`: what came back.
- `git`: output of a git command, or nothing when git refuses.
- `gitLines`: the same, split into lines.

## Check
`bun test domains/shell`

## Depends on
- none
