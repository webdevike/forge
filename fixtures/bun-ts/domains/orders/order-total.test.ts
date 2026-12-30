import { expect, test } from "bun:test";
import { orderTotal } from "./index.ts";

test("multiplies each line by its quantity and sums the lines", () => {
  const lines = [
    { unitPrice: { cents: 250, currency: "USD" }, quantity: 2 },
    { unitPrice: { cents: 99, currency: "USD" }, quantity: 1 },
  ];
  expect(orderTotal(lines, "USD")).toEqual({ cents: 599, currency: "USD" });
});
