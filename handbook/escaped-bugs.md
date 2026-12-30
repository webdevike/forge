# Escaped bugs

A bug that got past the checks is two bugs: the one in the code, and the gap in the checks. Close both.

Pick the strongest guard that fits, from the top:

1. **A type** that makes the bad state impossible to write.
2. **A rule or custom check** that finds the whole class of mistake everywhere.
3. **A test** with the real input that failed.

Then show the guard failing on the bug before the fix (`checks-must-fail-first.md`).

A new rule or check is a guardrail change, so it lands on its own, before or after the fix. The fix and its test land together.

"Be more careful" is not a guard. Neither is a note in a document, when a machine could check it.
