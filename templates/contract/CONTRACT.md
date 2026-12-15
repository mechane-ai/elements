---
name: mechane-elements
description:
  Build every application route with mechane elements 0.131.0 unified 5-page closed surface descriptors, coupled
  MechaneApp shell, branded tables and details, honest reads, zero consumer CSS, and automated verification.
governs:
  - 'src/**/*.ts'
  - 'src/**/*.tsx'
  - '!src/**/*.test.ts'
  - '!src/**/*.test.tsx'
---

# mechane elements

## Mount MechaneApp once, delete consumer CSS, and compose every route from the 5 closed page archetypes.

Stated by mechane elements 0.131.0 on 2026-12-10.

Import `@mechane-ai/elements/styles.css` once at the app entry. It includes the global `@layer reset`, so consumer apps
author zero local `.css` files, zero custom `<style>` / `style` overrides, and zero reserved `data-mechane-*` markers.
Mount `MechaneApp` from `@mechane-ai/elements/layout` as the single application root—it owns `ThemeProvider`, `Toaster`,
`SkipLink`, `LoadingScope` (keyed by `route.key`), `document.title`, and coupled `areas` navigation (`route.areaId ===
null` renders `FocusPage` cleanly without nesting `<main>`). Never import `@ui-sdk/*` directly alongside
`@mechane-ai/elements`.

Build every route with exactly one of the five closed page archetypes and never nest archetypes inside each other:

| Route role                                           | Archetype        | Entry                              |
| ---------------------------------------------------- | ---------------- | ---------------------------------- |
| Primary searchable or filterable entity index        | `CollectionPage` | `@mechane-ai/elements/collections` |
| Full-page record detail with back link               | `RecordPage`     | `@mechane-ai/elements/layout`      |
| Overview, analytics, charts, or multi-view workspace | `WorkspacePage`  | `@mechane-ai/elements/layout`      |
| Simultaneous-context split pane (inspector closed)   | `WorkbenchPage`  | `@mechane-ai/elements/layout`      |
| Centered single-column task (sign-in, onboarding)    | `FocusPage`      | `@mechane-ai/elements/layout`      |

All five archetypes share the same top-level slots: `title`, `read`, `actions`, `status`, `alert`, and `body`. Legacy
slots (`children`, `content`, `items`, `bleed`, `metrics`, `hero`, `placeholder`, `description`, `aside`, `banner`,
`header`) are forbidden at compile time and by `mechane/closed-page-body`. Pass only opaque `Surface<Kind, Data>`
descriptors (`collectionSurface`, `detailsSurface`, `metricsSurface`, `chartSurface`, `matrixSurface`, `formSurface`,
`readingSurface`, `viewportSurface`, `conversationSurface`, `workbenchSurface`); every surface automatically derives its
own geometry-matched loading skeleton with zero manual `placeholder` JSX.

Keep `SingleBody` to `{ kind: 'single', surface, facts?, properties? }` (`facts`: 0–4 inline facts; `properties`:
`detailsSurface`). Move multi-view destinations into `TabbedBody` (`{ kind: 'tabs', label, tabs: [{ id, label, body },
...] }`, `>= 2` tabs) or `RouteTabsBody` (`{ kind: 'route-tabs', label, tabs, selectedId, onNavigate?, body }`), which
forbid `facts` and `properties` above the tab bar. Keep `@mechane-ai/elements/unsafe` and
`@mechane-ai/elements/unsafe/plot` imports at zero (or ratcheted with `--max-unsafe=<N>` during an explicit migration).

```tsx
import { collectionSurface, detailsSurface, detailItems, tableColumns } from '@mechane-ai/elements/collections';
import { RecordPage } from '@mechane-ai/elements/layout';

<RecordPage
  back={{ label: 'Runs', href: '/runs' }}
  read={runRead}
  title={(run) => run.name}
  status={(run) => ({ label: run.statusLabel, tone: run.tone })}
  freshness={runFreshness}
  body={{
    kind: 'tabs',
    label: 'Run sections',
    tabs: [
      {
        id: 'jobs',
        label: 'Jobs',
        body: {
          kind: 'single',
          facts: [
            { label: 'Completed', value: (run) => `${run.completedJobs} / ${run.totalJobs}` },
            { label: 'Elapsed', value: (run) => run.elapsedLabel },
          ],
          surface: collectionSurface({
            caption: 'Run jobs',
            data: (run) => run.jobs,
            columns: jobColumns,
            getRowId: (job) => job.id,
            rowAction: { kind: 'navigation', href: (job) => (job.isReady ? `/jobs/${job.id}` : null) },
          }),
          properties: detailsSurface({
            fields: (run) => [
              detailItems.status('Status', run.statusLabel, run.tone),
              detailItems.copyId('Run ID', run.id),
            ],
            rawPayload: (run) => run.raw,
          }),
        },
      },
      {
        id: 'summary',
        label: 'Summary',
        body: {
          kind: 'single',
          surface: detailsSurface({
            fields: (run) => [
              detailItems.percent('Pass rate', run.passRate),
              detailItems.duration('Duration', run.durationMs),
            ],
          }),
        },
      },
    ],
  }}
/>;
```

## Use branded `tableColumns.*`, nullable `rowAction`, atomic queries, and unconditional chart chrome.

Stated by mechane elements 0.131.0 on 2026-12-10.

Define every table column via `tableColumns.*` (`primary`, `text`, `status`, `badge`, `identifier`, `copyId`, `number`,
`bar`, `progress`, `metric`, `percent`, `ratio`, `duration`, `currency`, `timestamp`, `link`, or audited
`tableColumns.unsafeCell` with a static `reason` >= 10 chars) and every detail field via `detailItems.*`. Cap primary
visible columns at `<= 7`, keep labels short (`<= 28` chars) and human-readable (never raw `snake_case`), and keep
`secondary` subtext short and scannable (never prose sentences).

Pass `rowAction` on every table. For entity rows, use `{ kind: 'navigation', href: (row) => string | null }` so pending
rows without a destination render as plain non-interactive rows (zero hover/link chrome) and activate in place once
ready. Opt out only for static reference tables with `{ kind: 'static', reason: '…' }`. For server-paged or URL-backed
lists, use `query={{ mode: 'atomic', value, onQueryChange }}` paired with `createQueryCodec`.

Keep standalone chart headings unconditional (`hideTitle` is removed; only internal `ChartHeaderOwnerContext` from a
sole-surface tab or article figure suppresses the heading). On `Matrix`, rely on default `cellValues="auto"`, use
`axisLabel` for compact axis labels in both `values` and `strip` modes, set `cell.ariaLabel` where helpful, and use
`cellAction`/`rowAction`/`columnAction` (mutually exclusive with `selected`/`onSelectedChange`).

## Compose honest reads with `useReadAll` and `readAfter`, and own writes through canonical actions and forms.

Stated by mechane elements 0.131.0 on 2026-12-10.

Scope cached reads to the viewer and full resource address. Show a matching result immediately after verifying
access. Withhold it while a required grant is unresolved and remove it on denial, even if another read fails.
Keep raw `fetch(...)` calls out of `pages/` and `components/`. Combine required reads atomically with `useReadAll({
resourceKey, reads })` (retains the last complete group during refreshes and flushes immediately on `resourceKey` change
or `kind: 'forbidden'`) and express dependent reads with `readAfter(parent, (data) => childRead)`.

Build forms with `formSurface` / `Form` / `FormDialog` / `FormField.*` from `@mechane-ai/elements/forms` (passing
`recordKey` to preserve dirty edits across refreshes, and `consequence="destructive"` + `confirm` for hard-to-undo
writes). Trigger standalone async writes with `MutationButton`, `useMutationAction`, or `PageAction` `{ kind: 'mutate' }`
(never passing `async` functions to `SyncVoid` callbacks). Never render manual `Refresh` / `Reload` / `Refetch` controls
(`NonRefreshLabel`), visible `"Loading…"` / `"Checking…"` / `"Fetching…"` text (`NonLoadingLabel`), narrating filler, or
toolbar `appearance: 'link'` / `trailingIcon` / `variant` / `tone` overrides.

## Verify static AST rules, rendered DOM structure, rail/tab route matrices, and interaction invariants in CI.

Stated by mechane elements 0.131.0 on 2026-12-10.

Run the 34-rule provenance-aware static AST checker on every change (keeping inner-loop checks under 5 seconds without
launching Chromium):

```sh
pnpm exec mechane-elements-check src
```

Assert rendered DOM structure across every route, rail area, and tab in Vitest/JSDOM with `assertMechaneRoutes` /
`verifyMechaneRoutes` and `verifyMechaneDocument` (covering `unowned-page-content`, `surface-owner-mismatch`,
`unexpected-nested-surface`, `chart-header-owner-missing`, `invalid-summary-content`, `rail-sidebar-area-mismatch`, and
`toolbar-action-appearance`), plus `verifyNavigationNoFlash`, `verifyMutationLock`, and `verifyDraftRetention` from
`@mechane-ai/elements/verify`:

```ts
import { assertMechaneRoutes } from '@mechane-ai/elements/verify';

await assertMechaneRoutes({
  routes: [{ path: '/runs' }, { path: '/runs/123' }],
  renderRoute: async (path) => renderAppAt(path),
  checkNavigationNoFlash: true,
});
```

Reserve Playwright browser verification (`verifyMechanePage`) for manual or release-only visual/layout qualification.
