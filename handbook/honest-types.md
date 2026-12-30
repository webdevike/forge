# Honest types

A type is a promise the checker relies on. Forge refuses the ways to make a promise without keeping it.

| Shortcut | Do this instead |
| --- | --- |
| giving parsed JSON a type | hand it straight to the validation library, or type it `unknown` (Python `object`, for TOML `dict[str, object]`) and narrow it |
| a validator that checks nothing (`z.custom<T>()`) | give it a real rule |
| a cast, a type predicate, `TypeGuard` | narrow where the value is used, or validate it |
| `items[0]`, `map[key]`, `split_at` | `get`, `first`, unpacking: a form that names the missing case |
| a module name built at run time, `createRequire`, `importlib` | a normal import, or a lookup table of known modules |
| code for one build only (`cfg(debug_assertions)`, `cfg(false)`) | the same code in every build |
| a macro that writes public items | write them out, or one generic function |
| a test or assertion behind `if`, `skip` or `todo` | run it always, or delete it |
| a leading `_` to quiet an unused warning | delete the thing |

Validate once, at the edge of the system, in the domain that owns the data. Everything inside then trusts its types.

Tests may index and parse freely: a crash there is a failing test.
