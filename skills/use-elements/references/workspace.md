# Workspace layout

## MechaneApp & AppShell

Mount `MechaneApp` from `@mechane-ai/elements/layout` as the single application root. It owns `ThemeProvider`,
`Toaster`, `SkipLink`, `LoadingScope` (keyed by `route.key`), `document.title` (`"<PageTitle> — <AppName>"`), and
coupled `areas` navigation:

- Pass one area (`areas: [area]`) for a rail-free `240px` sidebar, or two or more areas (`areas: TwoOrMore<AppArea>`)
  to couple the navigation rail and area-scoped sidebar automatically.
- Set `route.areaId = null` on focused destinations (`FocusPage`) so `MechaneApp` renders them cleanly outside
  `AppShell` without nesting `<main>`.
- Pass `scope` for the workspace/scope switcher (`SidebarSwitcher` derives its eyebrow from shell `appName` with
  deduplication—the `eyebrow` prop was removed in `0.131.0`) and `accountFooter` for the pinned account/settings menu.
- Pass `onNavigate` to intercept plain left-clicks on rail and sidebar links with built-in modified-click guards.

If mounting `AppShell` directly without `MechaneApp`, use coupled `navigation`:
`{ kind: 'single', area } | { kind: 'areas', areas: TwoOrMore<AppArea>, currentAreaId }`. The disconnected `rail`,
`sidebar`, and `sidebarHeader` props were removed and `NavigationRail` is now internal. `NavigationSection` labels stay
single-line with ellipsis truncation (`mechane/no-compound-nav-label`).

Place workspace-wide bottom controls in `bottomBar`. For DevTools, call `useDevToolsBar` once in the signed-in shell
with an app-specific local storage key and pass `isVisible ? <DevToolsBar /> : null` to `bottomBar`. The shortcut is
Command–Option–Shift–Backslash.

## The 5 unified page archetypes

Every route uses exactly one of five closed archetypes—never nested. All five share the exact same top-level slots:
`title`, `read`, `actions`, `status`, `alert`, and `body`. Legacy slots (`children`, `content`, `items`, `bleed`,
`metrics`, `hero`, `placeholder`, `description`, `aside`, `banner`, `header`) are rejected at compile time (`?: never`)
and by `mechane/closed-page-body`.

Page `body` accepts only opaque `Surface<Kind, Data>` descriptors registered in a private `WeakMap`—there are no
`*(node: ReactNode)` overloads, and every surface automatically derives its own geometry-matched loading skeleton (zero
manual `placeholder` JSX):

- **`CollectionPage` (`/collections`)** — Full-bleed primary entity index (`body: PageBody<Data, 'collection'>` with
  `collectionSurface`). Owns the single-row `48px` title bar, search/filter controls, optional `back` or `breadcrumbs`,
  quiet non-live `freshness`, and 0–3 canonical `actions`. Link entity rows to `RecordPage` via
  `rowAction: { kind: 'navigation', href: (row) => string | null }`.
- **`RecordPage` (`/layout`, promoted from `RecordPage.View`)** — Full-page record detail with `back`, shareable URL,
  domain `status` (rendered in the body identity row, never in the `48px` toolbar), optional `alert`, and `body`
  (`SingleBody`, `TabbedBody`, or `RouteTabsBody`).
- **`WorkspacePage` (`/layout`)** — Overview, analytics, charts, diagnostics, reports, or settings with optional `/`
  `breadcrumbs`, `status`, `alert`, `freshness`, `actions`, and `body` (`SingleBody`, `TabbedBody`, or `RouteTabsBody`).
  Use `WorkspacePagePlaceholder` only while cold route modules resolve before a page mounts.
- **`WorkbenchPage` (`/layout`)** — Full-height split-pane page strictly for simultaneous-context tools (e.g., scrubbing
  a replay or trace while inspecting details). Pass `workbenchSurface` (pairing `viewportSurface`, chart, or collection
  with an optional inspector rail of `detailsSurface` or `conversationSurface`). The inspector rail defaults to **closed**
  and restores focus on close. Place scrollable content in `WorkbenchScroll` and fixed bottom controls in
  `WorkbenchFooter`.
- **`FocusPage` (`/layout`)** — Centered single-column task page (`420px` max width) for sign-in, onboarding, or
  standalone confirmations outside `AppShell` (`route.areaId === null`). Accepts `SingleBody` with `'form' | 'reading' |
  'detail'` surfaces only.

## Insets inside a full-width surface

Let the page host space each closed surface. For a custom full-width section, import `PageInset` from
`@mechane-ai/elements/layout` around controls, metrics or charts that share a gutter. Nested insets share the
same padding. Keep the section heading and table outside it so their edges align with the workspace.
Use `ReadingColumn` for a centered, width-limited passage of prose or a form.

## Body shapes & closed surfaces

- **`SingleBody`**: `{ kind: 'single', surface, facts?, properties?, tools? }`
  - `surface`: one opaque `Surface` (`collectionSurface`, `detailsSurface`, `metricsSurface`, `chartSurface`,
    `matrixSurface`, `formSurface`, `readingSurface`, `viewportSurface`, `conversationSurface`, or `workbenchSurface`).
  - `facts`: optional `0–4` inline facts (`UpToFour<Fact<Data>>`) rendered in the body identity strip (e.g., Completed,
    Elapsed). Do not repeat fields already shown in a sole `detailsSurface` directly below.
  - `properties`: optional `detailsSurface` rendered as a quiet properties rail beside the primary surface (supports
    collapsed `rawPayload` JSON).
  - `tools`: optional `0–4` active-view controls (`BoundedViewTools`: canonical actions or quiet `{ kind: 'note', label }`
    status text such as `"Saved"`). On tabbed pages (`TabbedBody` / `RouteTabsBody`), `PageHost` portals `tools`
    automatically to the trailing edge of Bar 2 (`PageTabBar`) and collapses non-pinned text tools into a single quiet
    `⋯` overflow menu at `@container tab-bar (max-width: 560px)` so Bar 2 stays a single `48px` row. On untabbed pages,
    `tools` render cleanly beside Bar 1 actions without inventing fake tabs.

## Double-bar document workbenches (`0.141.0+`)

When building a tabbed document or editorial workbench on `WorkbenchPage`:

- **Bar 1 (Artifact identity, `48px`):** Short breadcrumb (`back` + concise `title`), `titleOwnership="document"` so the
  document sheet owns the single semantic `<h1>`, optional plain muted `identityStatus` (one lifecycle label like
  `Draft` or `Published` — never pill/badge soup), and quiet artifact-wide `actions` (`emphasis: 'quiet'`, icon-only
  `MenuAction` with `presentation: 'icon'` for `⋯`).
- **Bar 2 (Tabs + active-view tools, `48px`):** Tabs on the left; `SingleBody.tools` on the right (`Rev N ▾` menu with
  `isSelected` checkmarks, `meta`, `separatorBefore`, and Compare inside; quiet `Edit` or primary `Done`; icon-only `◫`
  inspector toggle last with `presentation: 'icon'`, `isPressed`, and `hasIndicator`).
- **Single-header inspector rail:** Pass `hideToggle: true` and `navigationStyle: 'menu'` on `WorkbenchInspectorSpec` so
  narrow multi-section rails render one `48px` `Section ▾  ×` header instead of a cramped nested tab strip. Reserve
  `emphasis: 'primary'` for active commits (`Done` / `Save`), never for toggling an inspector panel.
- **`TabbedBody`**: `{ kind: 'tabs', label, tabs: TwoOrMore<{ id, label, body }>, selectedId?, onSelect?, defaultSelectedId? }`
  - Renders full-width sticky top tabs (`data-mechane-tab-bar="top"`). Forbids `facts` and `properties` above the tab
    bar. Controlled `selectedId` requires `onSelect`.
  - A `collectionSurface` inside a named tab hoists search, filters, and actions into the tab bar automatically; a sole
    chart inside a named tab suppresses its duplicate heading automatically via internal `ChartHeaderOwnerContext`.
- **`RouteTabsBody`**: `{ kind: 'route-tabs', label, tabs: TwoOrMore<{ id, label, href }>, selectedId, onNavigate?, body }`
  - Renders full-width sticky top route tabs hosting one active `SingleBody`. Forbids `facts` and `properties` above the
    tab bar.

## Non-negotiable layout rules

- **Canonical `PageAction` & no manual Refresh buttons.** Page toolbars accept 0–3 `PageAction` items (`navigation`,
  `local`, `mutate`, `copy`, `menu`). `appearance: 'link'`, `trailingIcon`, and toolbar `variant`/`tone` overrides were
  removed in `0.131.0`. `NonRefreshLabel` bans `Refresh`, `Reload`, and `Refetch` at compile time, runtime, and AST
  check.
- **No consumer CSS & zero card bloat.** Bleed (`full`, `inset`, `reading`) is owned by each surface factory, never by
  page props or consumer stylesheets. Never wrap tables, metrics, or charts in `UnsafePanel` or manual wrappers.
- **Overlay frame isolation.** `Dialog.Popup` and `Popover.Popup` reset `QueryFrameContext` automatically so tables or
  controls inside overlays never attach to an enclosing collection header.
- **Escape hatch.** Demoted low-level primitives live in `@mechane-ai/elements/unsafe` and require a static string
  literal `reason` (`>= 10` characters).

## Scope controls and calendars

Use `SegmentedControl` from `/forms` only for 2–4 fixed choices (never dynamic `.map` lists). Put global scope pickers
in `MechaneApp` `scope` (`SidebarSwitcher`), and filterable entity selectors in `ComboboxControl`, `SelectControl`, or
`CollectionPage` filters. Use `ToggleGroup` for independent pressed choices.

Use `EventMonth` from `/forms/dates` for an event grid; supply display labels per civil date and handle the selected day
in the caller.
