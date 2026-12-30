# Dependency boundaries

A domain may use another domain only when its contract says so, and only through that domain's entry file.

| Pack | Entry file |
| --- | --- |
| `bun-ts` | `domains/<domain>/index.ts` |
| `python` | `src/<package>/<domain>/__init__.py` with `__all__` |
| `rust` | `domains/<domain>/src/lib.rs` |

Before adding an edge, read `DOMAINS.md` and ask in this order:

1. Can the caller pass the value in instead? Then no edge is needed.
2. Does the code belong in the other domain? Then move it there.
3. Is the edge right? Then add it to **Depends on** with the reason and run `forge map`.

No cycles. When two domains need each other, the part they share is a third domain.

Load modules by literal name. A name computed at run time hides the edge, so the check refuses it; choose between known modules with a lookup table.
