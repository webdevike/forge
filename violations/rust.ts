import type { Violation } from "./violation.ts";

const ORDERS = "domains/orders/src/lib.rs";
const ORDERS_MANIFEST = "domains/orders/Cargo.toml";
const MONEY = "domains/money/src/lib.rs";
const MONEY_MANIFEST = "domains/money/Cargo.toml";
const MONEY_CONTEXT = "domains/money/CONTEXT.md";
const MONEY_TEST = "domains/money/tests/add_money.rs";

export const rustViolations: readonly Violation[] = [
  {
    name: "a comment",
    step: "comments",
    says: /lib\.rs:\d+\n {4}comment: \/\/ sums/,
    apply: ({ append }) => append(ORDERS, "// sums the lines\n"),
  },
  {
    name: "a doc comment",
    step: "comments",
    says: /lib\.rs:\d+\n {4}comment: \/\/\/ Adds/,
    apply: ({ replace }) =>
      replace(MONEY, "pub fn add_money", "/// Adds two amounts.\npub fn add_money"),
  },
  {
    name: "a lint silenced in code",
    step: "comments",
    says: /check switched off in code: #\[allow\(dead_code\)\]/,
    apply: ({ append }) => append(MONEY, "\n#[allow(dead_code)]\nconst SPARE: i64 = 1;\n"),
  },
  {
    name: "an import across a forbidden domain edge",
    step: "contracts",
    says: /orders may not depend on stock/,
    apply: async ({ write, replace, run }) => {
      write(
        "domains/stock/Cargo.toml",
        '[package]\nname = "stock"\nversion.workspace = true\nedition.workspace = true\npublish.workspace = true\n\n[lints]\nworkspace = true\n',
      );
      write("domains/stock/src/lib.rs", "pub const SHELVES: i64 = 3;\n");
      write(
        "domains/stock/CONTEXT.md",
        "# stock\n\n## Purpose\nShelves.\n\n## Inputs\n- none\n\n## Outputs\n- `SHELVES`: how many.\n\n## Check\n`cargo test --package stock`\n\n## Depends on\n- none\n",
      );
      replace(
        ORDERS_MANIFEST,
        'money = { path = "../money" }',
        'money = { path = "../money" }\nstock = { path = "../stock" }',
      );
      await run("bun", ".forge/forge.js", "map");
    },
  },
  {
    name: "a domain cycle",
    step: "contracts",
    says: /money may not depend on orders/,
    apply: ({ replace }) =>
      replace(
        MONEY_MANIFEST,
        "[lints]",
        '[dev-dependencies]\norders = { path = "../orders" }\n\n[lints]',
      ),
  },
  {
    name: "a file borrowed from another domain by path",
    step: "comments",
    says: /check switched off in code: #\[path = "\.\.\/\.\.\/money\/src\/lib\.rs"\]/,
    apply: ({ append }) => append(ORDERS, '\n#[path = "../../money/src/lib.rs"]\nmod borrowed;\n'),
  },
  {
    name: "a missing CONTEXT.md",
    step: "contracts",
    says: /domain money has no contract/,
    apply: ({ remove }) => remove(MONEY_CONTEXT),
  },
  {
    name: "a stale CONTEXT.md (dependency nobody imports)",
    step: "contracts",
    says: /stale: depends on orders but no file imports it/,
    apply: ({ replace }) => replace(MONEY_CONTEXT, "- none", "- `orders`: totals"),
  },
  {
    name: "a stale CONTEXT.md (output that is gone)",
    step: "contracts",
    says: /"Outputs" lists subtract_money/,
    apply: ({ replace }) =>
      replace(MONEY_CONTEXT, "- `add_money`", "- `subtract_money`: the difference.\n- `add_money`"),
  },
  {
    name: "a dependency duplicating the reuse map",
    step: "reuse",
    says: /chrono duplicates "dates and times", which jiff already covers/,
    apply: async ({ run }) => {
      await run("cargo", "add", "--quiet", "--package", "orders", "chrono");
    },
  },
  {
    name: "a dependency nobody approved",
    step: "reuse",
    says: /fnv is not in reuse\.json/,
    apply: async ({ run }) => {
      await run("cargo", "add", "--quiet", "--package", "orders", "fnv");
    },
  },
  {
    name: "a copy-pasted block",
    step: "copies",
    says: /the same block, names aside/,
    apply: ({ append }) =>
      append(
        ORDERS,
        `
pub fn refund_total(items: &[OrderLine], currency: Currency) -> Result<Money, CurrencyMismatch> {
    items
        .iter()
        .try_fold(Money { cents: 0, currency }, |refund, item| {
            let price = Money {
                cents: item.unit_price.cents * item.quantity,
                currency: item.unit_price.currency,
            };
            add_money(refund, price)
        })
}
`,
      ),
  },
  {
    name: "an unused function",
    step: "lint",
    says: /function `shipping_fee` is never used/,
    apply: ({ append }) =>
      append(
        ORDERS,
        "\nconst fn shipping_fee(total: Money) -> i64 {\n    if total.cents >= 5000 { 0 } else { 499 }\n}\n",
      ),
  },
  {
    name: "an unused dependency",
    step: "unused",
    says: /thiserror/,
    apply: async ({ run }) => {
      await run("cargo", "add", "--quiet", "--package", "orders", "thiserror");
    },
  },
  {
    name: "a test that kills no mutant of its own",
    step: "mutation",
    says: /only bugs other tests already catch: fn adds_more_cents\(/,
    apply: ({ append }) =>
      append(
        MONEY_TEST,
        "\n#[test]\nfn adds_more_cents() {\n    assert_eq!(add_money(usd(1), usd(2)), Ok(usd(3)));\n}\n",
      ),
  },
  {
    name: "a test that asserts nothing",
    step: "escapes",
    says: /this test asserts nothing/,
    apply: ({ append }) =>
      append(MONEY_TEST, "\n#[test]\nfn runs() {\n    drop(add_money(usd(1), usd(2)));\n}\n"),
  },
  {
    name: "an edge case nobody met, with no test",
    step: "mutation",
    says: /orders\/src\/lib\.rs\n {4}tests miss/,
    apply: ({ replace }) =>
      replace(
        ORDERS,
        "    lines\n        .iter()",
        "    if lines.len() > 1000 {\n        return Ok(Money { cents: 0, currency });\n    }\n    lines\n        .iter()",
      ),
  },
  {
    name: "a lint config loosened together with a feature",
    step: "guardrails",
    says: /Cargo\.toml\n {4}a guardrail changed together with domains\/orders/,
    apply: ({ replace }) => {
      replace("Cargo.toml", 'unwrap_used = "warn"', 'unwrap_used = "allow"');
      replace(ORDERS, "|total, line|", "|sum, line|");
      replace(ORDERS, "add_money(total, price)", "add_money(sum, price)");
    },
  },
  {
    name: "a crate that opts out of the workspace lints",
    step: "guardrails",
    says: /domains\/orders\/Cargo\.toml\n {4}a guardrail changed together with/,
    apply: ({ replace }) => {
      replace(ORDERS_MANIFEST, "[lints]\nworkspace = true\n", "");
      replace(ORDERS, "|total, line|", "|sum, line|");
      replace(ORDERS, "add_money(total, price)", "add_money(sum, price)");
    },
  },
  {
    name: "a guardrail loosened in one commit and used in the next",
    step: "guardrails",
    says: /forge\.json\n {4}a guardrail changed together with/,
    apply: async ({ replace, git }) => {
      replace("forge.json", "80", "10");
      await git("commit", "--quiet", "--all", "--message", "chore: tune");
      replace(ORDERS, "|total, line|", "|sum, line|");
      replace(ORDERS, "add_money(total, price)", "add_money(sum, price)");
    },
  },
  {
    name: "a type error",
    step: "lint",
    says: /E0308/,
    apply: ({ replace }) => replace(ORDERS, "cents: 0,", 'cents: "0",'),
  },
  {
    name: "an unchecked index",
    step: "lint",
    says: /indexing may panic/,
    apply: ({ append }) =>
      append(
        ORDERS,
        "\n#[must_use]\npub const fn first_quantity(lines: &[OrderLine]) -> i64 {\n    lines[0].quantity\n}\n",
      ),
  },
];
