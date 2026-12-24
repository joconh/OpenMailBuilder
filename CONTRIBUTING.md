# Contributing to OpenMailBuilder

Thanks for wanting to help! This project is built with TDD and hexagonal architecture.

## Development setup

```bash
corepack enable          # or: npm i -g pnpm@9
pnpm install
pnpm dev                 # demo at http://127.0.0.1:5173
```

## Workflow

1. Pick or open an issue describing the change.
2. Write a failing test first (core domain/use case → adapter → component → E2E as appropriate).
3. Implement the smallest change that makes the test pass.
4. Run the full gate locally:

```bash
pnpm build && pnpm typecheck && pnpm lint && pnpm test && pnpm coverage && pnpm size
pnpm test:e2e
```

   The browser tests need all three engines once:
   `pnpm --filter @openmailbuilder/demo exec playwright install chromium firefox webkit`.

   CI requires at least 90% line, function and statement coverage and 85% branch
   coverage in each package, and no serious or critical WCAG 2.1 AA findings.

5. Commit using [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), in small focused commits.

## Where things go

| Change | Location |
| --- | --- |
| New domain rule / block behavior | `packages/core/src/design.ts` + tests in `packages/core/test` |
| HTML export behavior | `packages/core/src/renderer.ts` + tests |
| New use case / command | `packages/core/src/editor.ts` + tests |
| New storage/upload integration | `packages/dom/src` (or a new adapter package) behind an existing core port |
| UI behavior | `packages/vue/src` + component tests |
| Demo-only behavior | `apps/demo/src` + Playwright tests in `apps/demo/e2e` |

Keep `@openmailbuilder/core` free of Vue, DOM and storage dependencies. If a feature needs the outside world, add or use a port.

## Commit and PR expectations

- Tests accompany behavior changes.
- Public API changes update the README and `docs/architecture.md`.
- Bundle budgets (`pnpm size`) must stay green; discuss any budget change in the PR.
- Be respectful and constructive in reviews — see the MIT license spirit.
