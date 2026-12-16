# Contributing

1. **Fork** the repository and create a branch from `main`, for example `feat/scene-endpoint`.
2. **Develop inside the dev shell.** See [development.md](development.md).
3. **Keep the change focused.** Add or update tests, and update the docs for anything a user or developer would notice.
4. **Run the gate locally:** `./scripts/ci.sh` (lint, type check, tests and the coverage gate).
5. **Open a pull request** against `main`. Describe what changed and why, and how you tested it.
6. **Wait for the CI gate (`lint`, `test`, `container`) to go green** before you ask for a code review.

## Rules

- `main` is protected by a repository ruleset, with no bypass for anyone:
  - changes land only through a pull request;
  - the `lint`, `test` and `container` checks must pass before it can merge;
  - force-pushes to `main` and deleting it are blocked.
- Merge with a merge commit, so `main` keeps one commit per change.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `ci:`, `refactor:`, `test:`, `chore:`.
- Code should be clean and typed (`mypy --strict` passes). Write short docstrings that explain *why*, not *what*.
- Do not commit secrets. API keys are supplied at runtime and never stored in the repo.
