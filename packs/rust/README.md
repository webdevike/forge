# rust pack

A Cargo workspace with one crate per domain in `domains/<domain>/`. The compiler enforces the edges; the contract says which are allowed.

| Step | Tool | Version |
| --- | --- | --- |
| `style` | rustfmt | Rust 1.101.0 |
| `lint` | Clippy with `-D warnings`, pedantic, and no `unwrap`, `expect`, `panic` or indexing outside tests | Rust 1.101.0 |
| `licenses` | cargo-deny: licenses, bans, sources | 0.22.3 |
| `unused` | cargo-machete | 0.10.1 |
| `copies` | jscpd, also with names changed | 5.5.0 |
| `tests` | `cargo test` | Rust 1.101.0 |
| `mutation` | cargo-mutants | 27.1.0 |
| git hooks | lefthook | 2.3.3 |
| syntax trees for Forge's checks | web-tree-sitter and grammars | 0.27.3 |

Needs git, Bun (runs Forge and jscpd), rustup and the three cargo tools; `forge doctor` prints the install commands. `rust-toolchain.toml` pins the compiler and rustup fetches it.

## Choices

- **Lints are `warn` in `Cargo.toml` and errors in the check**, so a half-finished edit still compiles and cargo-mutants can build its mutants.
- **Every crate must end with `[lints]` `workspace = true`.** Leaving it out counts as a guardrail change.
- **Forge plants bugs cargo-mutants does not**: `if` conditions fixed to true and false, `.filter(...)` removed, `Err(...)` turned into a panic, struct fields and enum variants swapped for another value, and literals changed. Without them a good test for a type with no `Default` would look useless, and an untested branch would pass.
- **Lint and tests run twice**, with default features and with all features, so code behind a feature is checked too.
- **Security advisories are not part of the check** because they change without your code changing. Run `cargo deny check advisories` on a schedule.
- **`missing_errors_doc` and `missing_panics_doc` are off** because the handbook forbids doc comments.
