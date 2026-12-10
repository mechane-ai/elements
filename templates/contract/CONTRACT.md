---
name: mechane-elements
description:
  Build every application route with closed mechane elements 0.130.0 page archetypes, host-owned forms and atomic
  collection queries, unified actions, clickable tables, persistent cached reads, and automated verification.
governs:
  - 'src/**/*.ts'
  - 'src/**/*.tsx'
  - '!src/**/*.test.ts'
  - '!src/**/*.test.tsx'
---

# mechane elements

## Compose every route from closed page archetypes with single-row 48px navbars, top sticky tabs, and zero unsafe imports.

Stated by mechane elements 0.130.0 on 2026-12-10.

Mount one `AppShell` around the router outlet (`AppShell` defaults `mainId="app-content"` and renders `<SkipLink>`
automatically unless `hideSkipLink={true}`) and wrap the application root in `ThemeProvider` from
`@mechane-ai/elements/theme` so portaled overlays inherit light and dark themes (use `useOptionalTheme()` in portable
menus or widgets that may mount outside `ThemeProvider`). Never import `@ui-sdk/*` directly alongside
`@mechane-ai/elements`. Use `onNavigate` on `RouteLink`, `TextLink`, and `NavigationLink` for client-side routing
instead of duplicating modified-click helpers. Place workspace or scope pickers in `SidebarSwitcher` inside
`AppShell.sidebarHeader`, and pass `sidebarFooter={{ menu }}` for a rail-free account menu in single-area apps (reserve
`NavigationRail` for multi-area shells). Build every route with exactly one of the five closed page archetypes and never
nest page archetypes inside each other:

| Route role                                             | Archetype                     | Entry                              |
| ------------------------------------------------------ | ----------------------------- | ---------------------------------- |
| Primary searchable or filterable list                  | `CollectionPage`              | `@mechane-ai/elements/collections` |
| Full-page record detail with back link                 | `RecordPage.View`             | `@mechane-ai/elements/layout`      |
| Overview, analytics, or multi-view workspace           | `WorkspacePage`               | `@mechane-ai/elements/layout`      |
| Simultaneous-context split pane (e.g. trace + details) | `WorkbenchPage` / `Workbench` | `@mechane-ai/elements/layout`      |
| Centered single-column task (sign-in, confirmation)    | `FocusPage`                   | `@mechane-ai/elements/layout`      |

Keep the `48px` top page navbar single-row and free of `<Badge>`, `<Status>`, or `meta` pills—render record metadata
(`Status`, `Badge`, `CopyValue`, `Timestamp`) in a `Details` block built with `detailItems.*` inside the page body or
first tab. Cap each screen or active tab to 1–2 blocks (one primary surface, or one inset summary strip with `<= 5`
`Metric` items paired with one primary surface). Move additional views into unified top full-width sticky tabs
(`kind: 'tabs'` with explicit `onSelect` when controlled, or `kind: 'route-tabs'` for router outlets; minimum 2 tabs) on
`WorkspacePage` or `RecordPage.View`, or onto separate sidebar routes.

Keep tabbed `RecordPage.View` headers flush above the tab bar: render zero `description`, `metrics`, or `hero` blocks
above tabs. Omit `CollectionSection.title` inside a named tab so the panel never repeats the active tab title; a chart
hosted as the sole surface inside a named tab suppresses its duplicate visible title automatically via
`TabSoleSurfaceContext`.

Let archetypes own bleed and spacing: render tables and collections full-bleed (`bleed: 'full'` or `CollectionPage` /
`CollectionSection`), charts and grids in `bleed: 'inset'`, and prose or forms in `bleed: 'reading'`. Inside a tabbed
`WorkspacePage` (`single` or `summary-and-surface`) or `RecordPage.View`, let `CollectionSection` hoist its search,
filter, and action controls into the top tab bar automatically. Never wrap tables, metrics, or charts in bordered cards,
never add inline `style` or ad-hoc layout `className` utilities, and keep `@mechane-ai/elements/unsafe` and
`@mechane-ai/elements/unsafe/plot` imports at zero (or strictly ratcheted with `--max-unsafe=<N>` during an explicit
migration).

```tsx
import { CollectionSection, Details, DetailsPlaceholder, detailItems } from '@mechane-ai/elements/collections';
import { RecordPage } from '@mechane-ai/elements/layout';

<RecordPage.View
  backLabel="Runs"
  backHref="/runs"
  resourceKey={runId}
  read={runRead}
  placeholder={<DetailsPlaceholder rows={4} />}
  render={(run) => ({
    title: run.name,
    freshness: runFreshness,
    body: {
      kind: 'tabs',
      label: 'Run sections',
      items: [
        {
          id: 'overview',
          label: 'Overview',
          bleed: 'inset',
          content: (
            <Details
              items={[
                detailItems.status('Status', run.status, run.tone),
                detailItems.percent('Pass rate', run.passRate),
                detailItems.duration('Duration', run.durationMs),
                detailItems.copyId('Run ID', run.id),
              ]}
              rawPayload={run.raw}
            />
          ),
        },
        {
          id: 'artifacts',
          label: 'Artifacts',
          bleed: 'full',
          content: <CollectionSection caption="Artifacts" {...artifactsProps} />,
        },
      ],
    },
  })}
/>;
```

## Use atomic collection queries, clickable rows, typed `tableColumns.*`, and scoped bulk selection.

Stated by mechane elements 0.130.0 on 2026-12-10.

Use `CollectionPage` or `CollectionSection` for every searchable or filterable list so query controls attach to the
title header or parent tab bar; reserve standalone `DataTable` strictly for small static breakdowns
(`query={{ mode: 'static', reason }}`). For server-paged or URL-backed lists, use `query={{ mode: 'atomic', value, onQueryChange }}`
paired with `createQueryCodec` from `@mechane-ai/elements/collections` so search, filters, sort, pagination, and
`"Clear all"` update atomically without stale closures. For in-memory lists, `mode: 'local'` sorts directly via
`sortTableRows` using `tableColumns.*` `sortValue` accessors.

Pass `rowAction` on every `CollectionPage`, `CollectionSection`, and `DataTable`. Link entity rows to their full-page
`RecordPage.View` route with `rowAction={{ href }}` (or `rowAction={{ onAction }}` for non-route activation) instead of
opening right-edge slide-out drawers over lists. Opt out only for genuinely static reference tables with
`rowAction={{ mode: 'static', reason: '…' }}`.

Define columns with `tableColumns.*` (`primary`, `text`, `status`, `badge`, `identifier`, `copyId`, `number`, `percent`,
`ratio`, `duration`, `currency`, `metric`, `timestamp`, `link`). Cap primary visible columns at `<= 7` (mark overflow
columns `isSecondary: true`), keep column labels short (`<= 28` chars) and human-readable (never raw `snake_case`), and
keep `secondary` subtext short and scannable (never multi-word prose sentences). When supporting bulk mutations, pass
`selectionActions` so `CollectionPage` captures an immutable `SelectionSnapshot` when confirmation opens.

```tsx
import { CollectionPage, createQueryCodec, tableColumns } from '@mechane-ai/elements/collections';

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'running', label: 'Running' },
  { value: 'completed', label: 'Completed' },
] as const;

const columns = [
  tableColumns.primary({
    id: 'name',
    label: 'Run',
    canSort: true,
    text: (r: Run) => r.name,
    secondary: (r: Run) => r.model,
  }),
  tableColumns.status({ id: 'status', label: 'Status', value: (r: Run) => r.status, tone: (r: Run) => r.tone }),
  tableColumns.percent({ id: 'pass', label: 'Pass rate', canSort: true, value: (r: Run) => r.passRate }),
  tableColumns.duration({ id: 'duration', label: 'Duration', canSort: true, ms: (r: Run) => r.durationMs }),
  tableColumns.currency({ id: 'cost', label: 'Cost', canSort: true, usd: (r: Run) => r.costUsd }),
  tableColumns.timestamp({
    id: 'updated',
    label: 'Updated',
    ms: (r: Run) => r.updatedAtMs,
    format: 'relative',
    tooltip: true,
  }),
];

export const runsQueryCodec = createQueryCodec({
  filters: [{ id: 'status', defaultValue: '', options: statusOptions }],
  columns,
  pageSize: 25,
});

<CollectionPage
  title="Runs"
  columns={columns}
  getRowId={(run) => run.id}
  read={runsRead}
  freshness={runsFreshness}
  empty="No runs."
  query={{
    mode: 'atomic',
    value: query,
    search: { label: 'Find runs' },
    filters: [{ id: 'status', label: 'Status', defaultValue: '', options: statusOptions }],
    sortableColumns: runsQueryCodec.sortableColumns,
    pageSize: 25,
    onQueryChange,
  }}
  rowAction={{ href: (run) => `/runs/${run.id}` }}
/>;
```

## Own forms, mutations, cached reads, and charts through host primitives without visible `"Loading…"` copy or manual Refresh buttons.

Stated by mechane elements 0.130.0 on 2026-12-10.

Build forms with `Form`, `FormDialog`, and `FormField.{Text,Textarea,Select,Checkbox,Switch,Combobox}` from
`@mechane-ai/elements/forms` (passing `recordKey` to preserve dirty edits across refreshes, and `consequence="destructive"`
with `confirm` for hard-to-undo submissions). Trigger standalone async writes with `MutationButton`, `useMutationAction`,
or `PageAction` `{ kind: 'mutate' }` (declaring `consequence: 'destructive'` + `confirm` for destructive mutations, and
never passing `async` functions to synchronous `SyncVoid` callbacks such as `onSelect`, `onNavigate`, or `kind: 'local'`).

Store page reads in a persistent client cache (`@tanstack/db`, `@tanstack/query-core`, or `@tanstack/react-query`)
rather than ephemeral component-local `useState` + `useEffect` fetches, and keep raw `fetch(...)` calls out of `pages/`
and `components/`. Pass `read: ReadState<T>` and `resourceKey` directly into `ReadView`, `RecordPage.View`,
`CollectionPage`, `CollectionSection`, or named chart components (`LineChart`, `AreaChart`, `BarChart`, `ScatterPlot`,
`CurveChart`, `Histogram`, `Matrix`, `Sparkline`). Keep charts on `LineChart` / `AreaChart` supplying an explicit
`rangeStep` whenever `onRangeChange` is enabled, and never print visible `"Loading…"`, `"Checking…"`, or `"Fetching…"`
text (`NonLoadingLabel`), narrating filler, or manual `Refresh` / `Reload` / `Refetch` buttons (`NonRefreshLabel`).

## Verify static grammar, rendered DOM structure, route matrices, and interaction invariants in CI.

Stated by mechane elements 0.130.0 on 2026-12-10.

Default automated CI and local UI verification uses the provenance-aware static AST checker plus synchronous JSDOM
checks (keeping inner-loop checks under 5 seconds without launching Chromium):

```sh
pnpm exec mechane-elements-check src
```

Assert rendered DOM structure across every route and tab in one pass with `assertMechaneRoutes` / `verifyMechaneRoutes`
(which also reject empty DOM renders and inert tabs), plus `verifyNavigationNoFlash`, `verifyMutationLock`, and
`verifyDraftRetention` from `@mechane-ai/elements/verify`:

```ts
import { assertMechaneRoutes } from '@mechane-ai/elements/verify';

await assertMechaneRoutes({
  routes: [{ path: '/runs' }, { path: '/runs/123' }],
  renderRoute: async (path) => renderAppAt(path),
  checkNavigationNoFlash: true,
});
```

Playwright browser verification (`verifyMechanePage`) is strictly optional and reserved for manual or release-only
visual/layout qualification when a regression cannot be detected by static AST checks and JSDOM verification.
