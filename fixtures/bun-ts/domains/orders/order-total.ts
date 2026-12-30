import { addMoney, type Money } from "../money/index.ts";

export interface OrderLine {
  readonly unitPrice: Money;
  readonly quantity: number;
}

export function orderTotal(lines: readonly OrderLine[], currency: string): Money {
  let total: Money = { cents: 0, currency };
  for (const { unitPrice, quantity } of lines) {
    total = addMoney(total, { ...unitPrice, cents: unitPrice.cents * quantity });
  }
  return total;
}
