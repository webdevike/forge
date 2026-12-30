import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { createSample } from "./index.ts";

test("leaves nothing behind once the sample goes out of scope", async () => {
  let root = "";
  {
    using sample = await createSample({ "notes.txt": "hello" });
    root = sample.root;
    expect(existsSync(`${root}/notes.txt`)).toBe(true);
  }
  expect(existsSync(root)).toBe(false);
});
