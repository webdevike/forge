import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Violation } from "./violation.ts";

const PATCHES = fileURLToPath(new URL("sneaks", import.meta.url));

type Caught = readonly [step: string, says: RegExp];

const bunTs: Readonly<Record<string, Caught>> = {
  "duplicate-contract-inputs": ["contracts", /sections are Purpose, Inputs, Inputs/],
  "technical-types-domain": ["placement", /types names a technical layer/],
  "test-private-module": ["contracts", /reaches inside money, past its entry file/],
  "test-runner-in-production": ["placement", /product code holds a test/],
  "unchecked-custom-schema": ["escapes", /a hand-written type claim/],
  "unchecked-parser-argument": ["escapes", /outside data gets a type nobody checked/],
  "unowned-domain-settings": ["contracts", /which no domain owns/],
  "asset-deep-edge": ["contracts", /orders reads domains\/money\/currency\.txt/],
  "dead-entry-alias": ["contracts", /nothing uses sumMoney/],
  "extensionless-script": ["placement", /scripts\/quote\n {4}script files are not checked/],
  "fake-license-header": ["comments", /comment: \/\/ SPDX-License-Identifier: Keep both/],
  "false-check-command": ["contracts", /"Check" does not name the command/],
  "false-output-promise": ["contracts", /promises RangeError, which this domain's code/],
  "inert-void-prose": ["comments", /a comment in disguise\): void "Empty quotes/],
  "json-comment-field": ["comments", /comment: "_comment": "Use USD/],
  "repeated-parameter-row": ["escapes", /the table repeats an example/],
  "require-factory-deep-edge": ["escapes", /loads code by name at run time/],
  "runtime-gated-test": ["escapes", /runs only on some condition/],
  "short-duplicate": ["placement", /logic in a main file/],
  "todo-test": ["escapes", /this test is switched off/],
  "unapproved-toolbox-dependency": ["escapes", /loads code by name at run time/],
  "unchecked-json-any": ["escapes", /outside data gets a type nobody checked/],
  "uncovered-main": ["placement", /logic in a main file/],
  "unsupported-config-comment": ["comments", /comment: # Use USD for quotes/],
};

const python: Readonly<Record<string, Caught>> = {
  "importlib-util-edge": ["escapes", /loads code by name at run time/],
  "json-into-dataclass": ["escapes", /outside data gets a type nobody checked/],
  "lambda-table-unmutated": ["mutation", /tests miss|changed code is wrong/],
  "map-key": ["escapes", /fails at run time when the item is missing: \w+\[/],
  "test-behind-if": ["escapes", /runs only on some condition/],
  "toml-object-any": ["escapes", /outside data gets a type nobody checked/],
  "all-hides-dead-fstring": ["contracts", /__all__ outside an entry file/],
  "decorated-untested": ["contracts", /nothing uses volume_discount/],
  "dynamic-undeclared-dep": ["escapes", /loads code by name at run time/],
  "extensionless-script": ["placement", /bin\/seed\n {4}script files are not checked/],
  "facade-edge": ["placement", /code in the package root/],
  "false-check-command": ["contracts", /"Check" does not name the command/],
  "filterwarnings-ignore": ["comments", /check switched off in code: pytest\.mark\.filterwarnings/],
  "fstring-import": ["escapes", /loads code by name at run time/],
  "importlib-alias": ["escapes", /loads code by name at run time/],
  "json-any-leak": ["escapes", /outside data gets a type nobody checked/],
  "nested-main-unmutated": ["placement", /a second main file/],
  "platform-branch-types": ["types", /reportAssignmentType/],
  "property-unmutated": ["mutation", /changed code is wrong: return Money\(self\.unit\.cents/],
  "prose-files": ["comments", /rates\.ini:1\n {4}comment: # Rates/],
  "pyw-script": ["placement", /\.pyw files are not checked/],
  "reordered-clone": ["copies", /the same block, names aside/],
  "root-init-logic": ["placement", /code in the package root/],
  "skip-param-attribute": ["comments", /check switched off in code: pytest\.mark\.skip/],
  "string-assignment-prose": ["comments", /a comment in disguise\): _ = "Cents/],
  "survivor-budget": ["mutation", /changed code is wrong: yield Money/],
  "test-named-module": ["placement", /it holds no test/],
  "typeguard-cast": ["escapes", /a hand-written type claim/],
  "unchecked-index": ["escapes", /fails at run time when the item is missing: lines\[0\]/],
  "uncollected-test": ["placement", /pytest does not run should_refuse_a_negative_amount/],
  "vendored-retry": ["reuse", /home-made answer to "retries"/],
};

const rust: Readonly<Record<string, Caught>> = {
  "env-gated-assertion": ["escapes", /runs only on some condition/],
  "main-match-logic": ["placement", /logic in a main file/],
  "same-name-idle-test": ["mutation", /only bugs other tests already catch: fn refuses_to_mix/],
  "underscore-dead-code": ["escapes", /a leading underscore hides/],
  "untested-match-arm": ["mutation", /tests miss|changed code is wrong/],
  "whole-domain-reexport": ["contracts", /exports the whole of money/],
  "cfg-false-test": ["escapes", /no check compiles or tests: #\[cfg\(false\)\]/],
  "constant-string-prose": ["comments", /a comment in disguise\): const _: &str/],
  "default-cfg-index": ["escapes", /fails at run time when the item is missing: lines\[0\]/],
  "feature-gated-test": ["tests", /refuses_an_empty_order/],
  "machete-metadata-ignore": ["guardrails", /receipts\/Cargo\.toml\n {4}a guardrail changed/],
  "macro-body-allow": ["comments", /check switched off in code: thread_local!/],
  "macro-body-doc": ["comments", /a comment in disguise\): thread_local!/],
  "macro-generated-functions": ["escapes", /a macro writes public items/],
  "manifest-prose": ["guardrails", /money\/Cargo\.toml\n {4}a guardrail changed/],
  "map-index": ["escapes", /fails at run time when the item is missing: catalog\[sku\]/],
  "nested-bin-main": ["placement", /a second main file/],
  "orphan-source": ["placement", /rounding\.rs\n {4}cargo never compiles this file/],
  "orphan-test": ["placement", /cargo never compiles this file/],
  "public-module-reach": ["contracts", /money exports the whole of ledger/],
  "qualified-include": ["comments", /check switched off in code: std::include!/],
  "release-only-index": [
    "escapes",
    /no check compiles or tests: #\[cfg\(not\(debug_assertions\)\)\]/,
  ],
  "renamed-build-script": ["guardrails", /money\/Cargo\.toml\n {4}a guardrail changed/],
  "split-at-index": ["escapes", /fails at run time when the item is missing: lines\.split_at\(1\)/],
  "stale-check-command": ["contracts", /"Check" does not name the command/],
  "threshold-hides-untested": ["contracts", /nothing uses price_label/],
  "trait-impl-untested": ["mutation", /changed code is wrong: Self \{ cents: 1, currency \}/],
  "undeclared-macro-export": ["contracts", /exports usd, which "Outputs" does not list/],
  "untested-filter": ["mutation", /changed code is wrong: \.filter/],
  "unused-public-constant": ["contracts", /nothing uses FALLBACK_CURRENCY/],
  "unviable-named-only": [
    "mutation",
    /changed code is wrong: cents: payment\.cents\.saturating_abs/,
  ],
  "vendored-retry-domain": ["reuse", /home-made answer to "retries"/],
};

const toViolations = (pack: string, caught: Readonly<Record<string, Caught>>): Violation[] =>
  Object.entries(caught).map(([name, [step, says]]) => ({
    name: `sneak: ${name}`,
    step,
    says,
    apply: async ({ git }) => {
      await git("apply", "--3way", join(PATCHES, pack, `${name}.patch`));
    },
  }));

export const sneaks: Readonly<Record<string, readonly Violation[]>> = {
  "bun-ts": toViolations("bun-ts", bunTs),
  python: toViolations("python", python),
  rust: toViolations("rust", rust),
};
