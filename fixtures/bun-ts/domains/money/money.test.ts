import { expect, test } from "bun:test";
import { addMoney } from "./index.ts";

test("adds cents of one currency", () => {
  const sum = addMoney({ cents: 150, currency: "USD" }, { cents: 25, currency: "USD" });
  expect(sum).toEqual({ cents: 175, currency: "USD" });
});

test("refuses to mix currencies", () => {
  const mix = () => addMoney({ cents: 1, currency: "USD" }, { cents: 1, currency: "EUR" });
  expect(mix).toThrow("cannot add EUR to USD");
});
