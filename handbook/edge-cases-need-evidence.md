# Edge cases need evidence

Handle a case only when you can point at it: a bug report, a log line, a trace, a failing input, or a sentence in the contract. "What if" is not evidence.

Without evidence, let it fail loudly:

- Validate once, where data enters the system. Inside, trust the types.
- Do not catch an error you cannot act on. Let it reach the edge with its cause attached.
- No default that hides a missing value, no fallback path nobody has needed, no retry without a failure you have seen.
- An impossible state should be impossible to write down: change the type instead of checking for it.

With evidence, the fix brings a test that uses the real input (`escaped-bugs.md`).

Reviewer: for each branch, catch, default and option in the diff, ask which evidence it answers. Remove it when there is none.
