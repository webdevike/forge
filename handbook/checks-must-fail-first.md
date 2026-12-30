# A check must fail first

A check that has never failed proves nothing. Before you trust a test, rule, script or screenshot comparison, show it failing on the bug it is meant to catch.

1. Reproduce the bug, or put it back.
2. Run the check and see it fail, for the right reason, with a message that names the fix.
3. Fix the bug and see it pass.
4. Put both outputs in the commit message or the report.

If the check passes while the bug is there, the check is wrong. Usual causes: it takes another path than the user, it looks at the wrong thing, it swallows the error, or it ran on nothing.

Forge applies this to itself: `violations/` breaks a sample project once per rule and expects `forge check` to fail each time. A new check is not finished until it has its violation there.
