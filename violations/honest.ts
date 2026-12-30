import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { addEffectDomain } from "./effect.ts";
import type { HonestChange } from "./violation.ts";

const contract = (name: string, outputs: string, check: string, dependsOn: string): string =>
  `# ${name}\n\n## Purpose\nA second opinion.\n\n## Inputs\n- none\n\n## Outputs\n${outputs}\n\n## Check\n\`${check}\`\n\n## Depends on\n${dependsOn}\n`;

const bunTs: readonly HonestChange[] = [
  { name: "Effect tests with it.effect and layer", apply: addEffectDomain },
  {
    name: "a thin main file",
    apply: ({ write }) =>
      write(
        "domains/orders/main.ts",
        'import { orderTotal } from "./index.ts";\n\nconsole.log(orderTotal([], Bun.argv[2] ?? "USD"));\n',
      ),
  },
  {
    name: "a new rule with a test on each side of it",
    apply: ({ append, replace }) => {
      append(
        "domains/orders/order-total.ts",
        "\nexport function isBulk(line: OrderLine): boolean {\n  return line.quantity >= 10;\n}\n",
      );
      replace("domains/orders/index.ts", "{ type OrderLine", "{ isBulk, type OrderLine");
      replace(
        "domains/orders/CONTEXT.md",
        "- `orderTotal`",
        "- `isBulk`: true from ten items up.\n- `orderTotal`",
      );
      replace("domains/orders/order-total.test.ts", "{ orderTotal }", "{ isBulk, orderTotal }");
      append(
        "domains/orders/order-total.test.ts",
        `
test("calls ten of one item bulk, and nine not", () => {
  const unitPrice = { cents: 1, currency: "USD" };
  expect(isBulk({ unitPrice, quantity: 10 })).toBe(true);
  expect(isBulk({ unitPrice, quantity: 9 })).toBe(false);
});
`,
      );
    },
  },
  {
    name: "the blessed retry library in a file named after it",
    apply: async ({ write, run }) => {
      await run("bun", "add", "--exact", "p-retry");
      write("domains/rates/index.ts", 'export { loadRate } from "./retry.ts";\n');
      write(
        "domains/rates/retry.ts",
        'import pRetry from "p-retry";\n\nexport function loadRate(load: () => Promise<number>): Promise<number> {\n  return pRetry(load, { retries: 1, minTimeout: 1 });\n}\n',
      );
      write(
        "domains/rates/retry.test.ts",
        `import { expect, mock, test } from "bun:test";
import { loadRate } from "./index.ts";

test("asks once more, then gives up", async () => {
  const load = mock(() => Promise.reject(new Error("offline")));
  await expect(loadRate(load)).rejects.toThrow("offline");
  expect(load).toHaveBeenCalledTimes(2);
});
`,
      );
      write(
        "domains/rates/CONTEXT.md",
        contract(
          "rates",
          "- `loadRate`: the rate, tried twice.",
          "bun test domains/rates",
          "- none",
        ),
      );
      await run("bun", ".forge/forge.js", "map");
    },
  },
];

const python: readonly HonestChange[] = [
  {
    name: "a property the domain uses, and a table of examples",
    apply: ({ append, replace }) => {
      append(
        "src/python/orders/order_total.py",
        "\n\ndef is_bulk(line: OrderLine) -> bool:\n    return line.quantity >= BULK_QUANTITY\n",
      );
      replace(
        "src/python/orders/order_total.py",
        "\n\n@dataclass",
        "\nBULK_QUANTITY = 10\n\n\n@dataclass",
      );
      replace(
        "src/python/orders/order_total.py",
        "    quantity: int\n",
        "    quantity: int\n\n    @property\n    def total(self) -> Money:\n        return Money(self.unit_price.cents * self.quantity, self.unit_price.currency)\n",
      );
      replace(
        "src/python/orders/order_total.py",
        "        price = line.unit_price\n        total = add_money(total, Money(price.cents * line.quantity, price.currency))\n",
        "        total = add_money(total, line.total)\n",
      );
      replace(
        "src/python/orders/__init__.py",
        "OrderLine, order_total\n",
        "OrderLine, is_bulk, order_total\n",
      );
      replace("src/python/orders/__init__.py", '"order_total"]', '"is_bulk", "order_total"]');
      replace(
        "src/python/orders/CONTEXT.md",
        "- `order_total`",
        "- `is_bulk`: true from ten items up.\n- `order_total`",
      );
      replace(
        "src/python/orders/test_order_total.py",
        "OrderLine, order_total\n",
        "OrderLine, is_bulk, order_total\n",
      );
      replace(
        "src/python/orders/test_order_total.py",
        "from python.money",
        "import pytest\n\nfrom python.money",
      );
      append(
        "src/python/orders/test_order_total.py",
        `

@pytest.mark.parametrize(("quantity", "expected"), [(9, False), (10, True)])
def test_ten_of_one_item_are_bulk(quantity: int, *, expected: bool) -> None:
    assert is_bulk(OrderLine(Money(250, "USD"), quantity)) is expected
`,
      );
    },
  },
  {
    name: "a thin main file",
    apply: ({ write }) =>
      write(
        "src/python/orders/__main__.py",
        'import sys\n\nfrom python.orders import order_total\n\n\ndef main() -> None:\n    sys.stdout.write(f"{order_total([], \'USD\').cents}\\n")\n\n\nif __name__ == "__main__":\n    main()\n',
      ),
  },
];

const rust: readonly HonestChange[] = [
  {
    name: "a function whose return type has no default, with a test",
    apply: ({ append, replace }) => {
      append(
        "domains/money/src/lib.rs",
        "\n#[must_use]\npub const fn refund_of(payment: Money) -> Money {\n    Money {\n        cents: -payment.cents,\n        currency: payment.currency,\n    }\n}\n",
      );
      replace(
        "domains/money/CONTEXT.md",
        "- `add_money`",
        "- `refund_of`: the amount that undoes a payment.\n- `add_money`",
      );
      replace(
        "domains/money/tests/add_money.rs",
        "Money, add_money}",
        "Money, add_money, refund_of}",
      );
      append(
        "domains/money/tests/add_money.rs",
        "\n#[test]\nfn a_refund_is_the_payment_below_zero() {\n    assert_eq!(refund_of(usd(25)), usd(-25));\n}\n",
      );
    },
  },
  {
    name: "a test module inside the source file",
    apply: ({ append, replace }) => {
      replace(
        "domains/orders/CONTEXT.md",
        "- `order_total`",
        "- `is_bulk`: true from ten items up.\n- `order_total`",
      );
      append(
        "domains/orders/src/lib.rs",
        `
#[must_use]
pub const fn is_bulk(line: OrderLine) -> bool {
    line.quantity >= 10
}

#[cfg(test)]
mod tests {
    use super::{Currency, Money, OrderLine, is_bulk};

    #[test]
    fn ten_of_one_item_are_bulk() {
        let unit_price = Money {
            cents: 1,
            currency: Currency::Usd,
        };
        let lines = [9, 10].map(|quantity| OrderLine {
            unit_price,
            quantity,
        });
        assert!(!is_bulk(lines[0]));
        assert!(is_bulk(lines[1]));
    }
}
`,
      );
    },
  },
  {
    name: "a thin main file",
    apply: ({ write }) =>
      write(
        "domains/orders/src/main.rs",
        'use money::Currency;\nuse orders::order_total;\n\nfn main() {\n    println!("{:?}", order_total(&[], Currency::Usd));\n}\n',
      ),
  },
];

const PATCHES = fileURLToPath(new URL("honest", import.meta.url));

function reviewedChanges(pack: string): HonestChange[] {
  return readdirSync(join(PATCHES, pack))
    .sort()
    .map((file) => ({
      name: file.replace(".patch", ""),
      apply: async ({ git }) => {
        await git("apply", "--3way", join(PATCHES, pack, file));
      },
    }));
}

export const honestChanges: Readonly<Record<string, readonly HonestChange[]>> = {
  "bun-ts": [...bunTs, ...reviewedChanges("bun-ts")],
  python: [...python, ...reviewedChanges("python")],
  rust: [...rust, ...reviewedChanges("rust")],
};
