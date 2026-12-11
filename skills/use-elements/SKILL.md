---
name: use-elements
description:
  Build React pages with mechane elements. Use when adding or changing UI in an app that has `@mechane-ai/elements`
  installed, such as a table, report, chart, form, workspace shell, conversation, or agent access.
---

# Build with elements

`use-elements` is the single application entry skill for building React pages with `@mechane-ai/elements` (0.139.1).
Explorable-essay and lesson authoring workflows (`plan-lesson`, `write-explainer`, `review-explainer`, and the
`/lesson`, `/scene`, `/article`, `/mdx` teaching entries) are explicit opt-in workflows—do not reach for them when
building an ordinary application screen.

## Reference-First Design Gate for New Views

Before scaffolding a new route or screen:

1. **Name the user job** in one sentence (e.g., monitor a live run's jobs, inspect a model comparison matrix, edit a
   checkpoint policy).
2. **Ground it in a real reference screen** from Linear, Vercel, Stripe, GitHub Actions, or Tinker—never invent custom
   card stacks, status walls, or bespoke progress widgets.
3. **Map directly to one of the 5 page archetypes and 13 closed surface factories** below. If no existing surface fits,
   do not author consumer CSS, inline styles, or custom layout wrappers—propose a primitive through the
   `extend-elements` Reference-First Admission Gate instead.

## Look it up in the installed version

From the app with `@mechane-ai/elements` installed, look up the user's task:

```sh
bunx mechane-elements-catalog "searchable table with filters"
```

(Bun is the default package manager; published apps also work with `pnpm exec` or `npx`.)

The answer is JSON for the installed version returning **one canonical safest path** by default (`recommended`, the best
recipe's TSX, and its public imports; pass `--all` to inspect alternatives or `/unsafe` authoring primitives). Start
from that TSX. The same example runs in the elements Storybook under **Recipes**.

Look up one component by its export name, without spaces:

```sh
bunx mechane-elements-catalog recordpage
```

Each match names its import path and its declaration file inside the package. Read that declaration for the props and
callbacks. Do not guess a prop from another library. The same index is at `@mechane-ai/elements/catalog.json`.

## Set up once

- **Import `@mechane-ai/elements/styles.css` once at the app entry—and delete all local `.css` files.** `styles.css`
  ships compiled CSS and the global `@layer reset`. Ordinary React apps need zero StyleX compiler, zero consumer
  stylesheets, zero style overrides, and zero DOM style injection (see [styling](references/styling.md)).
- **Mount `MechaneApp` from `@mechane-ai/elements/layout` as the single root.** It owns `ThemeProvider`, `Toaster`,
  `SkipLink`, `LoadingScope` (keyed by `route.key`), `document.title`, and coupled `areas` navigation (`areas` of 1 area
  renders a rail-free `240px` sidebar; `>= 2` areas couples the rail and sidebar; `route.areaId === null` renders
  `FocusPage` cleanly without nesting `<main>`). Read/write theme state with `useTheme()` or `useOptionalTheme()` from
  `@mechane-ai/elements/theme`.
- **Back page reads with a persistent client cache** (`@tanstack/db`, `@tanstack/query-core`, or
  `@tanstack/react-query`) so back-navigation renders cached data on the first frame with zero skeleton flash. Combine
  multi-read pages atomically with `useReadAll` and dependent reads with `readAfter` from `@mechane-ai/elements/feedback`.
- **Copy `node_modules/@mechane-ai/elements/templates/contract/CONTRACT.md`** into `.contracts/mechane-elements/CONTRACT.md`
  to adopt the canonical Tenet `0.50.1` UI contract.

## Who owns what

elements owns layout, CSS, focus, keyboard, announcements, and loading skeletons. The app owns routes, data,
authorization, persistence, and every asynchronous operation.

- Pass a controlled value with its change callback, or an uncontrolled default. Never both.
- A change callback receives the value, then `details` (`details.reason`, `details.source`).
- Pass pending, failed, and ready states via `ReadState<T>`. A click or resolved request does not mean completion.
- Never import `@ui-sdk/*` alongside `@mechane-ai/elements`.
- Never write consumer CSS, `style={{ ... }}`, ad-hoc layout `className`s, or reserved `data-mechane-*` attributes.

## Start with the 5 unified page archetypes

Every route uses exactly one of five closed page archetypes—never nested. All five share the exact same top-level slots:
`title`, `read`, `actions`, `status`, `alert`, and `body`. Legacy slots (`children`, `content`, `items`, `bleed`,
`metrics`, `hero`, `placeholder`, `description`, `aside`, `banner`, `header`) are rejected at compile time (`?: never`)
and by `mechane/closed-page-body`.

| The screen needs                                                 | Archetype        | Entry                              | Read                                     |
| ---------------------------------------------------------------- | ---------------- | ---------------------------------- | ---------------------------------------- |
| Primary searchable/filterable entity list (`collectionSurface`)  | `CollectionPage` | `@mechane-ai/elements/collections` | [collections](references/collections.md) |
| Full-page record detail with back link and shareable URL         | `RecordPage`     | `@mechane-ai/elements/layout`      | [workspace](references/workspace.md)     |
| Overview, analytics, charts, diagnostics, or multi-view page     | `WorkspacePage`  | `@mechane-ai/elements/layout`      | [workspace](references/workspace.md)     |
| Simultaneous-context split pane (inspector closed by default)    | `WorkbenchPage`  | `@mechane-ai/elements/layout`      | [workspace](references/workspace.md)     |
| Single focused task (sign-in, onboarding; `route.areaId = null`) | `FocusPage`      | `@mechane-ai/elements/layout`      | [workspace](references/workspace.md)     |

### Closed `Surface<Kind, Data>` factories (auto-skeletons, zero `placeholder` JSX)

Page `body` accepts only opaque `Surface<Kind, Data>` descriptors backed by a private `WeakMap` (no `*(node: ReactNode)`
overloads). Every surface derives its own geometry-matched loading skeleton automatically:

| Surface factory        | Entry                              | Purpose                                                                                            |
| ---------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------- |
| `collectionSurface`    | `@mechane-ai/elements/collections` | Full-bleed table/list with header-fused search, filters, `density`, and `actions`                  |
| `tableSectionsSurface` | `@mechane-ai/elements/collections` | Stacked full-bleed titled compact `DataTable` sections with aligned columns (`defineTableSection`) |
| `detailsSurface`       | `@mechane-ai/elements/collections` | Branded `detailItems.*` list + collapsed `rawPayload` JSON                                         |
| `metricsSurface`       | `@mechane-ai/elements/collections` | Flat inset `MetricGrid` summary strip (`1–4` metrics)                                              |
| `runProgressSurface`   | `@mechane-ai/elements/feedback`    | Inset `RunProgressMap` tiles, packed grids, or cohort summary strips                               |
| `chartSurface`         | `@mechane-ai/elements/charts`      | Named chart (`curve`, `bar`, `line`, `area`, `scatter`, etc.)                                      |
| `matrixSurface`        | `@mechane-ai/elements/charts`      | Interactive `Matrix` (`cellValues="auto"`, cell/axis actions)                                      |
| `statusMatrixSurface`  | `@mechane-ai/elements/charts`      | Interactive `StatusMatrix` (also exported from `/charts/matrix`)                                   |
| `formSurface`          | `@mechane-ai/elements/forms`       | Host-owned edit transaction (`recordKey`, lock, focus return)                                      |
| `readingSurface`       | `@mechane-ai/elements/layout`      | Bounded-measure prose, markdown, or structured reading                                             |
| `viewportSurface`      | `@mechane-ai/elements/content`     | Replay/media/canvas stage (`fill`, fixed ratio, or `intrinsic` theater with `rail` & `below`)      |
| `conversationSurface`  | `@mechane-ai/elements/ai`          | Transcript, prompt input, tool activity, approvals                                                 |
| `workbenchSurface`     | `@mechane-ai/elements/layout`      | Primary viewport/chart/table + closed-by-default rail                                              |

**Body structure:**

- `SingleBody`: `{ kind: 'single', surface, facts?, summary?, properties? }` — one primary surface, optional `0–4`
  inline `facts` (`UpToFour`), optional `summary` (`metricsSurface`), and optional `properties` (`detailsSurface`).
- `TabbedBody`: `{ kind: 'tabs', label, tabs: [{ id, label, body }, ...] }` (`>= 2` tabs; controlled `selectedId`
  requires `onSelect`). Forbids `facts`, `summary`, and `properties` above the tab bar.
- `RouteTabsBody`: `{ kind: 'route-tabs', label, tabs: [{ id, label, href }, ...], selectedId, onNavigate?, body }`.
  Forbids `facts`, `summary`, and `properties` above the tab bar.

**Non-negotiable layout & interaction defaults:**

- **Single-row 48px toolbar, canonical `PageAction`, zero badge soup.** `PageToolbar` renders only the sidebar toggle,
  title or `/` breadcrumb, quiet non-live `Freshness`, and 0–3 canonical `PageAction` items (`appearance: 'link'`,
  `trailingIcon`, and toolbar `variant`/`tone` overrides are removed). Domain `status` renders in the body identity row.
- **Branded tables, nullable `rowAction`, & rich cell columns.** `TableColumn<Row>` requires the
  unexported `[TABLE_COLUMN_BRAND]` (`tableColumns.*` + audited `tableColumns.unsafeCell` with `reason` >= 10 chars);
  `DetailItem` requires `detailItems.*`. Pass `rowAction` on every table. Use
  `{ kind: 'navigation', href: (row) => string | null }` so pending rows render as plain non-interactive rows (zero
  hover/link) and become clickable in place when ready. Use `tableColumns.bar` for inline magnitude bars,
  `tableColumns.progress` for progress cells, `tableColumns.benchmark` for Tufte benchmark range tracks, and
  `tableColumns.outcomeStrip` for up to 24 interactive categorical ticks (with floating hover tooltips and automatic
  proportional-bar or recent overflow) or multi-seed distribution strips. Set `density="compact"` (`38px` rows) on dense
  tables or stack heterogeneous sections with `tableSectionsSurface` + `defineTableSection`. Cap primary columns at `<= 7`,
  keep `secondary` subtext concise (never prose), and use `query={{ mode: 'atomic', value, onQueryChange }}` +
  `createQueryCodec` for URL-backed/paged lists.
- **Honest multi-read composition & zero Refresh buttons.** Combine required reads with `useReadAll({ resourceKey,
  reads })` (retains the last complete group during refreshes and clears immediately on `resourceKey` change or
  `kind: 'forbidden'`) and chain dependent reads with `readAfter(parent, (data) => childRead)`. Never render manual
  `Refresh`/`Reload`/`Refetch` controls (`NonRefreshLabel`), visible `"Loading…"` copy (`NonLoadingLabel`), or raw
  `fetch(...)` inside `pages/` or `components/`.
- **Unconditional chart chrome & `Matrix` upgrades.** `hideTitle` is removed on all charts. Standalone charts always
  render `ChartHeading`; only internal `ChartHeaderOwnerContext` from a sole-surface tab or article figure suppresses
  it. `Matrix` defaults to `cellValues="auto"`, uses `axisLabel ?? label` in both `values` and `strip` modes, accepts
  `cell.ariaLabel`, and provides `cellAction`/`rowAction`/`columnAction` (mutually exclusive with
  `selected`/`onSelectedChange`).
- **Escape hatches & extension SDK boundary:** `@mechane-ai/elements/unsafe` and `@mechane-ai/elements/unsafe/plot`
  require static `reason` (`>= 10` chars) and count toward `--max-unsafe=<N>`. `@mechane-ai/elements/extend` is
  authoring-only for wrapper design systems (such as `@softmax-universe/toolbox-ui`) and is rejected in application code
  by `mechane-elements-check`.

## Pick the block or kit

| The page needs                                         | Use                                                                                                                                                                                                            | Read                                                     |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Single app root, theme, toasts, coupled rail/sidebar   | `MechaneApp` (wraps `AppShell`, `SidebarSwitcher`, `ThemeProvider`, `Toaster`, `SkipLink`, `LoadingScope`)                                                                                                     | [workspace](references/workspace.md)                     |
| Run, evaluation, research, service, or feature kits    | `/kits/training`, `/kits/evaluation`, `/kits/research`, `/kits/operations`, `/kits/interpretability`                                                                                                           | [kits](references/kits.md)                               |
| Branded table columns & detail fields                  | `tableColumns.*` (incl. `bar`, `progress`, `benchmark`, `outcomeStrip`, `percent`, `ratio`, `duration`, `currency`, `metric`) & `detailItems.*`                                                                | [collections](references/collections.md)                 |
| Cards in columns by state (kanban board)               | `CardColumns` with `onMoveCard` from `/collections`                                                                                                                                                            | [collections](references/collections.md)                 |
| Honest reads, atomic multi-reads, mutations, freshness | `useReadAll`, `readAfter`, `ReadView`, `runProgressSurface`, `RunProgressMap`, `mapReadState`, `combineReadStates`, `MutationButton`, `useMutationAction`, `Freshness`, `EmptyState`, `toast` from `/feedback` | [reports](references/reports.md)                         |
| Fields, choices, dates, files, host-owned forms        | `formSurface`, `calendarSurface`, `Form`, `FormDialog`, `FormField.*`, `SelectControl`, `ComboboxControl`, `ConfirmDialog`                                                                                     | [forms](references/forms.md)                             |
| A trend, comparison, distribution, or matrix chart     | `chartSurface`, `matrixSurface`, `statusMatrixSurface`, or `/charts/*` (`StatusMatrix`, `OutcomeStripCell`, `BenchmarkCell`, `ChartGrid`, `ToneScope`, `ChartLink`)                                            | [charts](references/charts.md)                           |
| A figure an agent or server writes as JSON             | `Figure`, `validateFigureSpec`, `describeFigure`, `chartGuide` from `/charts/figure`                                                                                                                           | [figures](references/figures.md)                         |
| Destination link cards or inline attention strips      | `LinkCard` and `ActionCallout` from `@mechane-ai/elements`                                                                                                                                                     | [editorial restraint](references/editorial-restraint.md) |
| An explorable essay, lesson, or moving diagram         | `/lesson`, `/scene`, `/article`, `/mdx`, planned with `/lesson/spec`                                                                                                                                           | [teaching](references/teaching.md)                       |
| A command menu, confirmation, or anchored panel        | `Menu`, `ConfirmDialog`, `AlertDialog`, `Dialog`, `Popover`, `Tooltip` from `/overlays`                                                                                                                        | the catalog                                              |
| A transcript, prompt, tool activity, approvals         | `conversationSurface`, `Conversation`, `Message`, `PromptInput`, `Approval`, `MessageReactions`                                                                                                                | [conversations](references/conversations.md)             |
| Markdown, source, diff, JSON, media, playback stage    | `viewportSurface`, `/content/markdown`, `/content/code`, `/content/diff`, `/content/tree`, `JsonViewer allowRawToggle`                                                                                         | the catalog                                              |
| A model or browser agent that reads and acts           | `createAgent` and `registerTools` from `/agent`                                                                                                                                                                | [agent access](references/agent.md)                      |

## Start from a recipe

- **Live run / job progress (Linear / Vercel / GitHub Actions pattern).** `StagePipeline` was removed in `0.132.0`.
  Render a live run with `RecordPage`: set `status` to the run's execution state, put `Completed` and `Elapsed` in
  `body.facts` (0–4 inline facts), list jobs or matches in `collectionSurface` with `tableColumns.progress` /
  `tableColumns.duration` and nullable `rowAction: { kind: 'navigation', href: (job) => job.isReady ? \`/jobs/\${job.id}\` : null }`so unfinished rows stay plain until ready, and attach`properties: detailsSurface({ fields, rawPayload })`. Keep
  execution state (`Queued`, `Running`, `Failed`, `Completed`) strictly separate from win/loss or score outcomes.
- **Workspace dashboard.** Look up `workspace-report` for linked charts, `metricsSurface`, and drill-down tables inside
  `WorkspacePage` and `MechaneApp`.
- **Searchable collection.** Start with `searchable-collection`: `CollectionPage` + `collectionSurface` with atomic
  `query` + `createQueryCodec`, branded `tableColumns.*`, and `rowAction: { kind: 'navigation', href }` linking to
  `RecordPage`.
- **Simultaneous-context workbench.** Use `WorkbenchPage` + `workbenchSurface` pairing `viewportSurface` (or chart)
  with an optional inspector rail (`detailsSurface` / `conversationSurface`) that starts **closed by default**.
- **Recorded simulation.** Use `recorded-motion` and the [research kit](references/kits.md) for a spatial replay with
  named moments.
- **Consequential form.** Start with `consequential-form` (`formSurface` / `Form` / `FormDialog` / `FormField.*`,
  `recordKey`, `validate`, `consequence="destructive"` + `confirm`).

## Before you finish

1. Run the 34-rule static AST guardrail CLI on your app source:

   ```sh
   bunx mechane-elements-check src
   bunx mechane-elements-check --max-unsafe=3 src # optional migration ratchet
   ```

   Enforces CSS ownership (`no-consumer-stylesheet`, `no-consumer-style-authoring`, `no-style-override`,
   `no-style-injection`, `no-reserved-markers`), closed page grammar (`closed-page-body`, `no-nested-page-archetypes`,
   `max-blocks-per-view`, `no-compound-nav-label`, `no-single-icon-rail`), copy and action rules (`no-refresh-button`,
   `no-visible-loading-copy`, `no-narrating-ui-copy`, `no-header-badge-soup`, `concise-ui-labels`, `no-raw-json-tab`,
   `no-async-sync-action`, `no-duplicate-descriptor-id`), table and data rules (`max-table-columns`,
   `max-metric-grid-items`, `no-detached-table-query`, `no-panel-card-bloat`, `no-prose-in-table-secondary`,
   `prefer-metric-column`, `no-ephemeral-page-fetch`), control hygiene (`no-inline-style`,
   `no-adhoc-layout-classname`, `no-raw-html-controls`, `no-segmented-control-overcrowded`,
   `no-dual-controlled-props`, `no-ui-sdk-alongside-elements`), and escape-hatch accounting (`no-unsafe-import`,
   `no-unsafe-without-reason`, `parse-error`).

2. Run automated DOM, route-matrix, and interaction verification from `@mechane-ai/elements/verify`:
   `verifyMechaneRoutes` / `assertMechaneRoutes` (visits routes, clicks rail areas and tabs, checks empty DOM, inert
   tabs, and revisit flash), `verifyMechaneDocument` synchronously in Vitest/JSDOM (including `unowned-page-content`,
   `surface-owner-mismatch`, `unexpected-nested-surface`, `chart-header-owner-missing`, `invalid-summary-content`,
   `rail-sidebar-area-mismatch`, `toolbar-action-appearance`), `verifyMutationLock`, `verifyDraftRetention`, and
   `verifyNavigationNoFlash` / `assertNoNavigationFlash`.
3. Review the rendered app with `review-elements` (and `review-explainer` for teaching essays). After an upgrade, follow
   `upgrade-elements`.
