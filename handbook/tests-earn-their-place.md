# Tests earn their place

A test stays only if it catches a bug that no other test catches. `forge check` measures this: it plants small bugs (mutants) in the domains you changed and records which tests notice each one. This mutation testing is slow, so the git hooks leave it out (`--fast`). It runs nightly, and whenever you run `forge check` yourself.

It fails when:

- a test in a file you touched catches nothing, or only what other tests already catch: delete it or assert something new;
- a line of code is reached by no test: test the behavior, or delete the line;
- you changed an expression and every bug planted in it goes unnoticed: assert the result it decides;
- a file scores under `minimumMutationScore` in `forge.json`.

How to write one that stays:

- Test through the domain's entry file, never its insides. The check refuses a test that imports a private module (Rust keeps its inline test modules).
- Name the behavior: "refuses to mix currencies", not "works" or "test 2".
- Assert the result a caller sees. Do not assert which functions were called.
- One example per rule. More examples of the same rule catch nothing new.
- No mocks of your own code. Pass in a small real value instead.

The tool knows only the bugs it can plant. If it refuses a test whose behavior you can break by hand without another test failing, do not contort the test: propose the missing bug as a guardrail change and show the break.

A surviving mutant is a question: does this behavior matter? If yes, assert it. If no, the code is probably not needed.
