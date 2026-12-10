---
name: use-elements
description:
  Build React pages with mechane elements. Use when adding or changing UI in an app that has `@mechane-ai/elements`
  installed, such as a table, report, chart, form, workspace shell, conversation, or agent access.
---

# Build with elements

`use-elements` is the single application entry skill for building React pages with `@mechane-ai/elements` (0.130.0).
Explorable-essay and lesson authoring workflows (`plan-lesson`, `write-explainer`, `review-explainer`, and the
`/lesson`, `/scene`, `/article`, `/mdx` teaching entries) are explicit opt-in workflows—do not reach for them when
building an ordinary application screen.

## Look it up in the installed version

From the app with `@mechane-ai/elements` installed, look up the user's task:

```sh
pnpm exec mechane-elements-catalog "searchable table with filters"
```

The answer is JSON for the installed version returning **one canonical safest path** by default (`recommended`, the best
recipe's TSX, and its public imports; pass `--all` to inspect alternatives or `/unsafe` authoring primitives). Start
from that TSX. The same example runs in the elements Storybook under **Recipes**.

Look up one component by its export name, without spaces:

```sh
pnpm exec mechane-elements-catalog segmentedcontrol
```

Each match names its import path and its declaration file inside the package. Read that declaration for the props and
callbacks. Do not guess a prop from another library. The same index is at `@mechane-ai/elements/catalog.json`.

## Set up once

- Import `@mechane-ai/elements/styles.css` once at the app entry. Ordinary React apps need no StyleX compiler.
- Wrap the app root in `ThemeProvider` from `@mechane-ai/elements/theme` (use `useTheme()` to read or change
  `'system' | 'light' | 'dark'`, or `useOptionalTheme()` in portable widgets that may mount outside `ThemeProvider`) so
  portaled menus, dialogs, and tooltips inherit the active theme automatically. Use `applyDocumentTheme` or `themeProps`
  directly only for SSR document roots or isolated previews (see [styling](references/styling.md)).
- Mount one `Toaster` from `/feedback` at the root when the app reports outcomes with `toast`.
- Back page reads with a persistent client cache (`@tanstack/db`, `@tanstack/query-core`, or `@tanstack/react-query`) so
  back-navigation renders cached data on the first frame with zero skeleton flash.
- Supply the app's own reset and fonts. See [styling](references/styling.md) for layers, tokens and a nonce policy.
- Copy `node_modules/@mechane-ai/elements/templates/contract/CONTRACT.md` into `.contracts/mechane-elements/CONTRACT.md`
  to adopt the canonical Tenet `0.50.1` UI contract.

## Who owns what

elements owns the interaction, focus, keyboard, announcements and appearance. The app owns routes, data, authorization,
persistence and every asynchronous operation.

- Pass a controlled value with its change callback, or an uncontrolled default. Never both.
- A change callback receives the value, then the change details. `details.reason` names what happened and
  `details.source` says whether a pointer, the keyboard, an agent or code caused it.
- Pass pending, failed and ready states in. A click or a resolved request does not mean the operation completed.
- Import from the family that owns the interaction. Do not import `@ui-sdk/react` beside elements for the same control.
- Use a named `variant`, `tone` or `density`. There is no size, padding or radius prop. `xstyle` takes placement only,
  such as width or alignment.

## Start with the 5 page archetypes

Every screen uses one of five closed page archetypes inside `AppShell`. Pick the archetype first, then pick a domain kit
or surface to place inside it.

| The screen needs                                               | Use                                                                                                                  | Read                                     |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| A primary searchable/filterable list (drill down to a record)  | `CollectionPage` from `/collections` (required `rowAction={{ href }}` -> `RecordPage.View`)                          | [collections](references/collections.md) |
| One record's detail view with a shareable URL and back link    | `RecordPage.View` from `/layout` (`read`, `aside`, `actions`, `freshness`, unified top sticky `tabs`/`route-tabs`)   | [workspace](references/workspace.md)     |
| An overview, analytics, or multi-view workspace (`1–2` blocks) | `WorkspacePage` from `/layout` (`body`: `single`, `summary-and-surface`, unified top sticky `tabs`, or `route-tabs`) | [workspace](references/workspace.md)     |
| Simultaneous context while scrubbing a trace or timeline       | `WorkbenchPage` / `Workbench` + `Details` from `/layout` & `/collections`                                            | [workspace](references/workspace.md)     |
| A single focused task (sign-in, onboarding, confirmation)      | `FocusPage` from `/layout`                                                                                           | [workspace](references/workspace.md)     |

**Non-negotiable layout & interaction defaults:**

- **Single-row 48px top navbar & zero badge soup.** `PageToolbar` locks to a single `48px` row with only the sidebar
  toggle, single-line title or `/` breadcrumb, quiet non-live `Freshness`, and bounded typed `PageAction` or collection
  query controls—never put `<Badge>`, `<Status>`, or `meta` pills in the top navbar. Put record metadata in a `Details`
  block inside the record body or first tab.
- **No manual Refresh buttons, unified actions, symmetric writes, zero `"Loading…"` titles & zero back-navigation flash.** Live reads
  update quietly; surface degraded sync state with `Freshness` from `/feedback` (silent while `live`; exposes `Retry`
  only when `stale` or `offline`) and handle read failures inline in `ReadView` (with `resourceKey` to flush stale data
  when switching records), `EmptyState`, or a collection header failure popover. Build forms with `Form`, `FormDialog`,
  and `FormField.*`, and trigger standalone async mutations with `MutationButton`, `useMutationAction`, or `PageAction`
  `{ kind: 'mutate' }` (declaring `consequence: 'destructive'` with required `confirm` for destructive writes, and never
  passing `async` callbacks to `SyncVoid` props). `PageAction` enforces `NonRefreshLabel`, and page/placeholder/empty-state
  titles enforce `NonLoadingLabel` at compile time. Store reads in `@tanstack/db` or `@tanstack/query-core` and keep raw
  `fetch(...)` out of `pages/` and `components/`.
- **1–2 blocks per view & unified top full-width tabs.** Cap each screen or tab to 1 primary surface (optionally paired
  with 1 summary strip of `<= 5` `Metric` items). Put additional views in `WorkspacePage` or `RecordPage.View`
  `body={{ kind: 'tabs' | 'route-tabs', ... }}` (`>= 2` tabs; controlled `tabs` requires `onSelect` at compile time) or
  separate sidebar routes. Tabbed `RecordPage.View` renders zero `description`, `metrics`, or `hero` content above the
  tab bar; a hosted `CollectionSection` automatically hoists its controls into the tab bar (even in `summary-and-surface`
  tabs) and lets you omit `title`, while a sole chart inside a named tab suppresses its duplicate visible title
  automatically via `TabSoleSurfaceContext`.
- **Atomic collection queries, clickable-by-default tables, `detailItems.*` & scoped bulk selection.** Use
  `query={{ mode: 'atomic', value, onQueryChange }}` + `createQueryCodec` for URL-backed/paged collections (eliminating
  stale closures) and `mode: 'local'` for real in-memory sorting. `rowAction` is required on `CollectionPage`,
  `CollectionSection`, and `DataTable` (opt out explicitly with `rowAction={{ mode: 'static', reason }}`). Keep tables
  at `<= 7` primary columns, use `tableColumns.{percent,ratio,duration,currency,metric}` and matching `detailItems.*`
  formatters, keep `secondary` subtext short and scannable (never prose), and let opposing-alignment gutters separate
  right-aligned numbers/timestamps/actions from adjacent text automatically. `CollectionFilters` guarantee a reset option
  plus `"Clear all"` and automatic `filteredEmpty`. Pass `selectionActions` for immutable `SelectionSnapshot` bulk
  mutations, and tuck raw JSON payloads into `<Details rawPayload={record} />`.
- **Intrinsic geometry, zero card bloat.** Never wrap tables, metrics, or charts in bordered cards or manual insets.
  `CollectionPage` and `CollectionSection` span full width with header-fused search/filters; `RecordPage.View` and
  `WorkspacePage` control `bleed: 'inset' | 'full' | 'reading'`. Use `LinkCard` for destination cards and
  `ActionCallout` for inline attention strips instead of generic `Panel` wrappers.
- **Escape hatch:** Demoted low-level and compound primitives (`UnsafePageLayout`, `UnsafePageSection`,
  `UnsafePageInset`, `UnsafePanel`, `UnsafeRecordPage`, `UnsafeFigureGrid`, `UnsafeDataTable`, `UnsafeAsyncRegion`,
  `UnsafeSkeleton`, `UnsafeContentTabs`, `UnsafeSelect`, `unsafeCell`, raw compound `Field`/`Dialog`/`AlertDialog`/`Combobox`)
  live in `@mechane-ai/elements/unsafe` (and custom low-level plots in `@mechane-ai/elements/unsafe/plot`) and count
  against `--max-unsafe=<N>`.

## Pick the block or kit

| The page needs                                         | Use                                                                                                                                                                                                                         | Read                                                     |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| A run, evaluation, research, service or feature view   | A kit from `/kits/training`, `/kits/evaluation`, `/kits/research`, `/kits/operations`, `/kits/interpretability`                                                                                                             | [kits](references/kits.md)                               |
| An app frame with switcher, sidebar and phone nav      | `AppShell` (`sidebarHeader={<SidebarSwitcher />}`, `sidebar`, `sidebarFooter={{ menu }}`, optional multi-area `rail`/`railFooter`, `bottomBar`) from `/layout`                                                              | [workspace](references/workspace.md)                     |
| A searchable/filterable list inside a record or tab    | `CollectionSection` from `/collections` (header-attached search & filters)                                                                                                                                                  | [collections](references/collections.md)                 |
| A small static breakdown or reference table            | `DataTable` (`query={{ mode: 'static', reason }}`) and `tableColumns` from `/collections`                                                                                                                                   | [collections](references/collections.md)                 |
| Records as cards in columns by state (a kanban board)  | `CardColumns` with `onMoveCard` from `/collections`                                                                                                                                                                         | [collections](references/collections.md)                 |
| Async pending, empty, failed, live refresh & mutations | `ReadView` / `ReadState<T>`, `StagePipeline`, `RunProgressMap`, `MutationButton`, `useMutationAction`, `mapReadState`, `combineReadStates`, `Freshness`, `LoadingScope`, `EmptyState`, `Toaster` / `toast` from `/feedback` | [reports](references/reports.md)                         |
| Fields, choices, dates, files, a save                  | `Form`, `FormDialog`, `FormField.*`, `SelectControl`, `ComboboxControl`, `MutationButton`, `ConfirmDialog`                                                                                                                  | [forms](references/forms.md)                             |
| A trend, comparison, distribution or relationship      | One chart from a `/charts/*` entry (`StatusMatrix` in `/charts/matrix`, `OutcomeStripCell` in `/charts/cells`, `read` prop native, `ChartGrid` for multi-chart layouts, `ChartPlaceholder` while pending)                   | [charts](references/charts.md)                           |
| A figure an agent or a server writes as JSON           | `Figure`, `validateFigureSpec`, `describeFigure` and `chartGuide` from `/charts/figure`                                                                                                                                     | [figures](references/figures.md)                         |
| Destination link cards or inline attention strips      | `LinkCard` and `ActionCallout` from `@mechane-ai/elements` (replaces bordered `Panel`)                                                                                                                                      | [editorial restraint](references/editorial-restraint.md) |
| Page focus, zero-card layout, anti-slop copy           | Flat `MetricGrid`, `WorkspacePage` tabs, `CollectionPage`, concise titles                                                                                                                                                   | [editorial restraint](references/editorial-restraint.md) |
| An explorable essay, a lesson, a moving diagram        | `/lesson`, `/scene`, `/article` and `/mdx`, planned with `/lesson/spec`                                                                                                                                                     | [teaching](references/teaching.md)                       |
| A command menu, a confirmation, an anchored panel      | `Menu`, `ConfirmDialog`, `AlertDialog`, `Dialog`, `Popover`, `Tooltip` from `/overlays`                                                                                                                                     | the catalog                                              |
| Route destinations or in-page/in-record tabs           | `PageNavigation` for route links; `WorkspacePage` or `RecordPage.View` (`tabs` / `route-tabs`)                                                                                                                              | [workspace](references/workspace.md)                     |
| A transcript, a prompt, tool activity, approvals       | `Conversation`, `Message`, `PromptInput`, `Approval`                                                                                                                                                                        | [conversations](references/conversations.md)             |
| Emoji reactions on a message                           | `MessageReactions` in `Message`'s `reactions` slot                                                                                                                                                                          | [conversations](references/conversations.md)             |
| Markdown, source, diff, JSON, media, playback stage    | `/content/markdown`, `/content/code`, `/content/diff`, `/content/tree`, `/content` (`JsonViewer allowRawToggle`, `ViewportFrame`)                                                                                           | the catalog                                              |
| A model or browser agent that reads and acts           | `createAgent` and `registerTools` from `/agent`                                                                                                                                                                             | [agent access](references/agent.md)                      |

## Start from a recipe

- **Workspace dashboard.** Look up `workspace-report` for linked charts, metrics and a drill-down table inside a
  `WorkspacePage` and `AppShell`. Look up `workspace-files` for loading, empty and detail views, or `session-timeline`
  for agent activity. Each recipe's catalog entry names a runnable Storybook example.
- **Research history.** Start with `research-history` for a `StreamTimeline` of linked milestones and observed
  intervals. Each lane carries its regular-weight label on the time axis. Supply the two times for a recorded interval
  and the launch destination when available. Keep loaded rows visible during backfill and restore the time window, row
  and source focus on Back. See [timeline composition](references/charts.md#timeline).
- **Searchable collection.** Start with the `searchable-collection` recipe. `CollectionPage` owns its heading,
  header-fused search/filter controls and read boundary, and `tableColumns` defines single-line columns cleanly. Supply
  all authorized rows for local search, or a controlled query for paged data. Link each record to its full-page
  `RecordPage` detail route via `rowAction={{ href }}` and restore the query and position on Back. Do not open
  right-edge slide-out inspector drawers or list pop-out panels over a collection, and keep full collection lists
  separate from KPI/chart dashboards.
- **Multi-view workspace.** Mount `AppShell` around the router outlet and put `WorkspacePage` on each overview or
  analytics route. Use `body={{ kind: 'summary-and-surface', summary, surface, bleed: 'full' | 'inset' | 'reading' }}`
  for a metric strip above one primary surface, `body={{ kind: 'tabs', label, tabs }}` (`>= 2` tabs) for local/linked
  views, or `body={{ kind: 'route-tabs', label, tabs, selectedId, outlet }}` for router `<Outlet />` layout routes. Put
  the workspace or scope picker in `SidebarSwitcher` inside `AppShell.sidebarHeader` and use `WorkspacePagePlaceholder`
  while cold routes resolve.
- **Linked figures.** Give each model, run or series one id. Wrap coordinated charts in `ChartGrid`
  (`layout="auto" | "2-up" | "hero-aside" | "3-up"`, `ids`, optional `title`) — or `ToneScope` + `ChartLink` directly —
  so a thing keeps one hue and inspecting it in one figure marks it in the others.
- **Recorded simulation.** Use the `recorded-motion` recipe and the [research kit](references/kits.md) for a draggable
  spatial replay, named moments and matching stills.
- **A chart you cannot name.** Read `chartGuide` from `/charts/figure`, or the chooser in
  [charts](references/charts.md). It lists all 50 registered charts by family, with when to use each one.
- **Allocation report.** Show how one total divides with a parts strip above one explanatory chart. Give each part one
  tone everywhere.
- **Consequential form.** Start with the `consequential-form` recipe (`Form`, `FormDialog`, `FormField.*`,
  `recordKey`, `validate`, `consequence="destructive"` + `confirm`). The host owns draft retention, double-submit
  locking, first-invalid-field focus return, dirty-dismiss protection, and inline retry.

For a task outside the recipes, search the catalog for a public component and compose it with the archetypes above. In a
running elements Storybook, an MCP client can also discover components and examples at `/mcp`.

## Before you finish

1. Run the static AST guardrail CLI on your app source:

   ```sh
   pnpm exec mechane-elements-check src
   pnpm exec mechane-elements-check --max-unsafe=3 src # optional migration ratchet
   ```

   Powered by provenance-aware `oxc-parser` (tracking aliased and namespace imports), it enforces semantic rules
   including `no-refresh-button`, `no-visible-loading-copy`, `no-narrating-ui-copy`, `no-header-badge-soup`,
   `max-table-columns` (`<= 7`), `max-metric-grid-items` (`<= 5`), `concise-ui-labels`, `max-blocks-per-view`,
   `no-detached-table-query`, `no-panel-card-bloat`, `no-prose-in-table-secondary`, `no-ephemeral-page-fetch`,
   `no-duplicate-descriptor-id`, `no-async-sync-action`, `no-unsafe-import` (including `/unsafe/plot` and
   `tableColumns.unsafeCell`; pass `--max-unsafe=<N>` or `--allow-unsafe` during migration), `no-unsafe-without-reason`
   (`>= 10` chars), `no-inline-style`, `no-adhoc-layout-classname`, `no-raw-html-controls`,
   `no-segmented-control-overcrowded`, `no-dual-controlled-props`, `no-nested-page-archetypes`,
   `no-ui-sdk-alongside-elements`, and `parse-error`.

2. Run automated DOM & interaction verification from `@mechane-ai/elements/verify`: `verifyMechaneRoutes(options)` /
   `assertMechaneRoutes(options)` for full route + tab + empty-DOM + inert-tab + revisit matrices,
   `verifyMechaneDocument(root?, options?)` synchronously in Vitest/JSDOM unit tests, `verifyMutationLock` and
   `verifyDraftRetention` for transaction safety, `verifyMechanePage(page, options?)` + `formatVerifyReport(report)` in
   Playwright browser tests, and `verifyNavigationNoFlash(root?)` / `assertNoNavigationFlash(root?)` on cached route
   round-trips.
3. Check the page with the `review-elements` skill: keyboard alone, every read state, a phone width, the dark theme, and
   what an agent sees. Check an explorable essay with the `review-explainer` skill too. After a package upgrade, follow
   the `upgrade-elements` skill.
