# Contributing

## Branching & Commits
- Create feature/fix branches from `main` (e.g. `feat/...`, `fix/...`, `chore/...`).
- Use [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `chore:`, `docs:`, `test:`.

## Verification Before Pushing
Run the full check suite:
```bash
npm run verify
```
This runs ESLint, TypeScript typechecking across all workspaces, Vitest unit/integration tests, and production builds (including `widget.js`).
