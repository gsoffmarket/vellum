# Contributing

1. Read [docs/architecture.md](docs/architecture.md), especially the invariants.
2. Branch from `main` and keep each pull request to one self-contained change.
3. Run `npm run typecheck`, `npm test` and `npm run build` before you push. Run `npm run test:live`
   when you touch `src/hyperliquid.ts`.
4. Put tests in the same change as the code. A bug fix comes with a test that reproduces the bug.
5. Use conventional commit subjects (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `ci:`,
   `chore:`), imperative and under 72 characters, with a body that says why.

If you change a formula in `src/receipt.ts` or the shape of the data file, bump `METHOD_VERSION`
and describe the change in [CHANGELOG.md](CHANGELOG.md).

User-facing text goes in `src/strings.ts`. Visual changes follow
[docs/design-system.md](docs/design-system.md).
