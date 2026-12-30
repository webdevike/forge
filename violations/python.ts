import type { Violation } from "./violation.ts";

const ORDER_TOTAL = "src/python/orders/order_total.py";
const ORDER_TEST = "src/python/orders/test_order_total.py";
const MONEY = "src/python/money/money.py";
const MONEY_CONTEXT = "src/python/money/CONTEXT.md";
const MONEY_TEST = "src/python/money/test_money.py";

const FREE_SHIPPING = `

FREE_FROM_CENTS = 5000
FEE_CENTS = 499


def shipping_fee(total: Money) -> Money:
    return Money(0 if total.cents >= FREE_FROM_CENTS else FEE_CENTS, total.currency)
`;

export const pythonViolations: readonly Violation[] = [
  {
    name: "a comment",
    step: "comments",
    says: /order_total\.py:\d+\n {4}comment: # sums/,
    apply: ({ append }) => append(ORDER_TOTAL, "# sums the lines\n"),
  },
  {
    name: "a docstring",
    step: "comments",
    says: /a comment in disguise\): """Sum/,
    apply: ({ replace }) =>
      replace(ORDER_TOTAL, "    total = Money(0", '    """Sum the lines."""\n    total = Money(0'),
  },
  {
    name: "an import across a forbidden domain edge",
    step: "contracts",
    says: /money may not depend on orders/,
    apply: ({ replace }) =>
      replace(
        MONEY_TEST,
        "from python.money import",
        "from python.orders import OrderLine\nfrom python.money import",
      ),
  },
  {
    name: "a forbidden domain edge seen by import-linter",
    step: "boundaries",
    says: /money may import only: itself BROKEN/,
    apply: ({ replace }) =>
      replace(
        MONEY_TEST,
        "from python.money import",
        "from python.orders import OrderLine\nfrom python.money import",
      ),
  },
  {
    name: "a deep import past a domain's entry file",
    step: "contracts",
    says: /reaches inside money, past its entry file \(python\.money\.money\)/,
    apply: ({ replace }) =>
      replace(ORDER_TOTAL, "from python.money import", "from python.money.money import"),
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
    says: /requests duplicates "http client", which httpx already covers/,
    apply: async ({ run }) => {
      await run("uv", "add", "--quiet", "requests");
    },
  },
  {
    name: "a dependency nobody approved",
    step: "reuse",
    says: /humanize is not in reuse\.json/,
    apply: async ({ run }) => {
      await run("uv", "add", "--quiet", "humanize");
    },
  },
  {
    name: "a copy-pasted block",
    step: "copies",
    says: /the same block, names aside/,
    apply: ({ write }) =>
      write(
        "src/python/orders/refund_total.py",
        `from collections.abc import Iterable

from python.money import Money, add_money
from python.orders.order_total import OrderLine


def refund_total(items: Iterable[OrderLine], currency: str) -> Money:
    refund = Money(0, currency)
    for item in items:
        price = item.unit_price
        refund = add_money(refund, Money(price.cents * item.quantity, price.currency))
    return refund
`,
      ),
  },
  {
    name: "an unused export",
    step: "unused",
    says: /shipping_fee/,
    apply: ({ append }) => append(ORDER_TOTAL, FREE_SHIPPING),
  },
  {
    name: "an unused dependency",
    step: "unused",
    says: /DEP002 'httpx' defined as a dependency but not used/,
    apply: async ({ run }) => {
      await run("uv", "add", "--quiet", "httpx");
    },
  },
  {
    name: "a test that kills no mutant of its own",
    step: "mutation",
    says: /only bugs other tests already catch: def test_adds_more_cents\(/,
    apply: ({ append }) =>
      append(
        MONEY_TEST,
        `

def test_adds_more_cents() -> None:
    assert add_money(Money(1, "EUR"), Money(2, "EUR")).cents == 3
`,
      ),
  },
  {
    name: "an edge case nobody met, with no test",
    step: "mutation",
    says: /order_total\.py\n {4}tests miss/,
    apply: ({ replace }) =>
      replace(
        ORDER_TOTAL,
        "    total = Money(0, currency)",
        '    if not currency:\n        raise ValueError(currency, "is not a currency")\n    total = Money(0, currency)',
      ),
  },
  {
    name: "a lint config loosened together with a feature",
    step: "guardrails",
    says: /pyproject\.toml\n {4}a guardrail changed together with src\/python\/money/,
    apply: ({ replace }) => {
      replace("pyproject.toml", 'typeCheckingMode = "strict"', 'typeCheckingMode = "basic"');
      replace(MONEY, "ValueError", "RuntimeError");
    },
  },
  {
    name: "a guardrail loosened in one commit and used in the next",
    step: "guardrails",
    says: /forge\.json\n {4}a guardrail changed together with/,
    apply: async ({ replace, git }) => {
      replace("forge.json", "80", "10");
      await git("commit", "--quiet", "--all", "--message", "chore: tune");
      replace(MONEY, "ValueError", "RuntimeError");
    },
  },
  {
    name: "a type error",
    step: "types",
    says: /reportArgumentType/,
    apply: ({ replace }) => replace(ORDER_TOTAL, "Money(0, currency)", 'Money("0", currency)'),
  },
  {
    name: "an unchecked index",
    step: "types",
    says: /reportOptionalSubscript/,
    apply: ({ replace }) => {
      replace(ORDER_TEST, "from python.money", "import re\n\nfrom python.money");
      replace(
        ORDER_TEST,
        '== Money(599, "USD")',
        '== Money(int(re.match(r"\\d+", "599")[0]), "USD")',
      );
    },
  },
];
