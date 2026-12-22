---
name: check-acceptance
description: Map each acceptance criterion in the docs/*/PRD.md files to the tests that prove it, run them and report gaps. Use before finishing a task from a PLAN.md, or when asked whether the acceptance criteria are covered.
---

# Check the acceptance criteria

1. Read the numbered criteria in each `docs/*/PRD.md`, and in the matching `PLAN.md` which tasks are done. Criteria of a released version must keep holding.
2. For each criterion, find the tests that prove it (`grep -rn` in `tests/`). Read their assertions: a test name alone is not proof. Include the failure path: a criterion that forbids something needs a test that tries it.
3. Run `docker compose up -d --wait db`, then `pnpm test`.
4. Report one line per criterion: the test files and test names, and one of:
   - **covered**: an assertion fails if the criterion breaks;
   - **partial**: say what is not asserted;
   - **missing**: no test;
   - **not yet due**: its task in the `PLAN.md` is not done. Say which task.
5. Do not count manual checks as coverage; list them apart. Do not change code unless asked.
