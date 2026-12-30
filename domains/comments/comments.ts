import type { Finding, Project } from "../project/index.ts";
import { type Located, readSyntax } from "../syntax/index.ts";

const SPDX_NAME = String.raw`\(?[A-Za-z0-9][A-Za-z0-9.+-]*\)?`;
const HOLDER = String.raw`\d{4}(-\d{4})?( [\w.,<>@&-]+){1,5}`;
const LICENSE_LINE = new RegExp(
  String.raw`^(SPDX-License-Identifier: ${SPDX_NAME}( (AND|OR|WITH) ${SPDX_NAME})*|SPDX-FileCopyrightText: ${HOLDER}|Copyright (\(c\) )?${HOLDER})$`,
);
const COMMENT_MARKERS = /^\s*(\/\*+|\/\/[/!]?|#|<!--|\*(?!\/))?\s?|\s*(\*\/|-->)\s*$/g;
const HEADER_LINES = 6;

const COMMENT_FIX =
  "delete it; put the intent in a name, a type, an invariant the code enforces, or the commit message (.forge/handbook/no-comments.md)";
const SUPPRESSION_FIX =
  "delete it and fix what the tool reported; if the tool is wrong, change the rule in its own commit (.forge/handbook/guardrails.md)";

export async function checkComments(project: Project): Promise<Finding[]> {
  const approvals = new Set(
    project.config.approvedDirectives
      .filter((approval) => approval.reason.trim() !== "")
      .map((approval) => approvalKey(approval.file, approval.text)),
  );
  const perFile = await Promise.all(
    project.files.map((file) => checkFile(project, file, approvals)),
  );
  return perFile.flat();
}

async function checkFile(
  project: Project,
  file: string,
  approvals: ReadonlySet<string>,
): Promise<Finding[]> {
  const syntax = await readSyntax(file, project.read(file));
  const isApproved = (found: Located): boolean => approvals.has(approvalKey(file, found.text));
  return [
    ...syntax.comments
      .filter((comment) => !(isShebang(comment) || isLicense(comment) || isApproved(comment)))
      .map((comment) => describe(file, comment, "comment", COMMENT_FIX)),
    ...syntax.narrations.map((narration) =>
      describe(file, narration, "text that runs nothing (a comment in disguise)", COMMENT_FIX),
    ),
    ...syntax.suppressions
      .filter((suppression) => !isApproved(suppression))
      .map((suppression) =>
        describe(file, suppression, "check switched off in code", SUPPRESSION_FIX),
      ),
  ];
}

function approvalKey(file: string, text: string): string {
  return `${file}\n${text.trim()}`;
}

function describe(file: string, found: Located, problem: string, fix: string): Finding {
  const excerpt = found.text.replace(/\s+/g, " ").slice(0, 80);
  return { where: `${file}:${found.line}`, problem: `${problem}: ${excerpt}`, fix };
}

function isShebang(comment: Located): boolean {
  return comment.line === 1 && comment.text.startsWith("#!");
}

function isLicense(comment: Located): boolean {
  const lines = comment.text
    .split("\n")
    .map((line) => line.replace(COMMENT_MARKERS, "").trim())
    .filter((line) => line !== "");
  return (
    comment.line <= HEADER_LINES &&
    lines.length > 0 &&
    lines.every((line) => LICENSE_LINE.test(line))
  );
}
