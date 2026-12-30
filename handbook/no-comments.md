# No comments

Code carries no comments, docstrings or notes. A comment is a claim nothing checks, and it goes stale while the code moves on.

| You want to say | Put it in |
| --- | --- |
| what this does | the name of the function, value or type |
| what a value means or which are allowed | a type: a union, a branded or new type, an enum |
| what must be true here | code that throws or fails to compile when it is not |
| why this odd thing exists | a test named after the behavior it protects |
| why it changed | the commit message |
| how a caller uses the domain | its `CONTEXT.md` |

Allowed: a shebang on the first line, and a license header (`SPDX-License-Identifier: ...` or `Copyright <year> <holder>`).

Directives that silence a tool are comments too. One is accepted only when `forge.json` lists its file, its exact text and a reason under `approvedDirectives`, and that file is a guardrail (`guardrails.md`).

Text that runs nothing counts as a comment: a bare string, a `doc` attribute, a `"_comment"` key.
