import { afterEach, expect, spyOn, test } from "bun:test";
import { createSample } from "../sample/index.ts";
import { runCli } from "./index.ts";

const errors = spyOn(console, "error").mockImplementation(() => undefined);
afterEach(() => errors.mockClear());

test("refuses a misspelled step instead of passing without running it", async () => {
  using sample = await createSample({ "reuse.json": "{}" });
  expect(await runCli(["check", "--only", "guardrail"], sample.root)).toBe(1);
  expect(errors.mock.calls.join()).toContain("no step called guardrail");
});
