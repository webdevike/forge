# Locked acceptance

The builder never grades its own work.

1. Before building, the owner agrees on acceptance examples: concrete inputs and the result a user would see. They go in `acceptance/<feature>.md`, committed on their own. That folder is a guardrail, so a feature change cannot touch it.
2. The builder builds until `forge check` passes.
3. A separate judge decides. It runs on a different model, and gets only two things: the running product and the acceptance examples. It does not see the code, the diff, the plan or the builder's report.
4. The judge uses the product the way a person does and answers each example with pass or fail and what it saw. "Could not try it" is a fail.
5. A fail goes back to the builder as what the judge saw, not as a suggested fix.

The judge must act through the same path as a user. Example: a test clicked a button through the browser's debugging protocol and passed, while a real mouse could not reach it because a window drag region covered it. The check drove a different path than the user.

An example that turns out wrong is changed by the owner, alone, with the reason in the commit message.
