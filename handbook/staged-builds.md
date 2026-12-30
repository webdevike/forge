# Staged builds

Build in stages that each end in something you can run. Do the riskiest part first.

1. Name the combination most likely to sink the plan: two tools that have not worked together, a limit nobody measured, a platform nobody tried.
2. Stage 0 is the smallest thing that proves that combination, ended by a **gate test**: one command, one expected result, written before the stage starts.
3. If the gate fails, change the plan. Do not start the next stage on a promise.
4. Each later stage ends the same way, with its own gate, and leaves the project passing `forge check`.

After each stage write `STATE.md`: what is done, the command output that shows it, and what nobody has verified. "Not verified" is never empty by accident; look for it.

Easy parts first feels like progress and hides the risk until it is expensive.
