# Release notes for applications

Newer releases appear first. Each section lists what an application must change, then what it may adopt.

## 0.146.0

Hover, press, selection, opening and closing now change at once. Dialogs, disclosures, segmented controls, hover cards,
chart highlights, status tiles and timeline handles have no transition. Loaders, arriving content, notifications,
progress values and lessons still move.

- Remove `motion` from `Dialog.Backdrop` and `Dialog.Popup`. No dialog has a transition, so there is nothing to turn off.
- `motion.drawerDuration` and `motion.drawerEasing` are gone. Nothing used them.
- A wrapper design system should remove the transitions of its own hover, press and selected states.

## 0.145.5

`AppShell` and `MechaneApp` now show notifications on both standard and focused pages.
Keep `hideToaster` on `AppShell` if your application supplies its own notification region.

## 0.145.4

Chart readouts now stay visible when the pointer moves within a mark, including a scatter point.
Moving into empty space clears the hover readout. No application changes are required.

## 0.145.3

Page copy actions use their label as the accessible name and announce the result separately.
Give a page action the full command, such as `Copy link`. For `CopyValue`, name the value, such as
`record ID`. The control adds “Copy” and includes the visible identifier when present.

## 0.145.2

Page layouts and `ReadView` build placeholders only for a pending read without usable data. No migration is required.
`readAfter` now propagates a child's `forbidden` result even when the parent refresh also failed. `mapReadState`
skips the transform for denied data. On Back, check the current viewer's access before reusing a cached result.

## 0.145.1

Pending page titles have an accessible name before the visual placeholder appears. The read region still owns
the loading announcement. Four metrics in a column grid now wrap in pairs when only three columns would fit.

## 0.145.0

- `PageInset` from `@mechane-ai/elements/layout` now provides the standard gutter inside a full-width section.
  Nested insets share one gutter. Keep tables and section headings outside it.
- Cold reads that finish before their placeholder appears display immediately. A delayed refresh indicator leaves
  content and toolbar actions in place.
- Charts fit their container on first paint. `chartSurface` uses the chart's default height or its static `height`
  and reserves the legend row. Loading plots use faint guides at the requested height.
- `MetricGrid layout="columns"` now fits two inline trends on phone widths when space allows.

## 0.144.0

No breaking changes for application code. elements `0.144.0` adds bounded multi-pane workspace primitives and controlled analytical chart/timeline primitives for synchronized replay and trace workbenches.

### Adopt

- **Bounded `PaneLayout` (`@mechane-ai/elements/layout`):**
  - Exported `PaneLayout` and `PanePanel` with deterministic `single`, `split`, `pip`, `quad`, and `inspector` presets, keyboard-accessible resize handles (`Separator` role + arrow/Home/End/PageUp/PageDown keys), drag persistence callbacks, and bounded `minSize`/`maxSize` constraints.
- **Controlled analytical chart & timeline primitives (`@mechane-ai/elements/charts`):**
  - Added controlled cursor, brush/range selection, event markers, and band highlights across `ChartLinkProvider`, `ChartRange`, `CurveChart`, `TimeSeriesChart`, and `TraceTimeline` so sibling analytical panels scrub in lockstep without re-rendering full figure trees.

## 0.143.0

No breaking changes for application code. elements `0.143.0` ships six backwards-compatible Lego-block upgrades across collections, forms, and charts: native incremental pagination recovery (`loadMore`), richer `tableColumns.link` cells, independent `ReadState` per `tableSectionsSurface` section, `Clear filters` recovery on custom `filteredEmptyTitle`, a narrow `onLifecycleChange` observer on `Form` / `FormDialog` / `formSurface`, and integer Y-axis ticks on count `BarChart` figures.

### Adopt

- **Native incremental pagination recovery (`@mechane-ai/elements/collections`):**
  - Exported `CollectionEndProps` and added optional `loadMore?: CollectionEndProps` to `DataTable`, `CollectionSection`, and `collectionSurface` (accepting either a direct value or `(parentData) => CollectionEndProps | undefined`).
  - `ready` enables automatic scroll-end loading (automatically suspended during first-page refreshes when `read.status === 'pending'`) with an accessible `Load more` action; `loading` disables auto-loading and renders a quiet busy indicator while preserving rows; `error` disables auto-loading (never auto-retried on scroll) and renders the local failure message with an accessible `Retry` button; `complete` disables auto-loading and renders nothing unless an optional `message` is provided.
- **Enhanced `tableColumns.link` (`@mechane-ai/elements/collections`):**
  - Added per-row `isExternal?: boolean | ((row: Row) => boolean)`, `role?: 'primary' | 'text'` (preserving primary-column geometry and placeholder layout), internal `onNavigate?: (row: Row, href: string) => void` (delegating to `StyledRouteLink` modifier-click and middle-click semantics), and `missingHref?: 'dash' | 'text'` (default `'dash'`; `'text'` renders the plain label instead of `—` when `href` is null or empty).
- **Independent `ReadState` for `tableSectionsSurface` / `defineTableSection` (`@mechane-ai/elements/collections`):**
  - `TableSectionSpec<Row>` now accepts either `data: ReadonlyArray<Row>` or `read: ReadState<ReadonlyArray<Row>>` (mutually exclusive), plus optional `resourceKey`, `errorTitle`, `retryLabel`, and `placeholderRows`.
  - Section headings, metadata, and `View all` actions remain mounted across pending, refresh, and failed states while the table body renders inside an independent `ReadView` boundary using the section's real `columns`, `density`, and `hideHeaders`.
  - Refined `alignSectionColumns` so standalone single sections and multi-section tables without flexible trailing tracks keep flexible primary columns instead of forcing a fixed `200px` width.
- **Preserved `Clear filters` recovery & placeholder density (`@mechane-ai/elements/collections`):**
  - Supplying `filteredEmptyTitle` on `collectionSurface` or `CollectionSection` customizes the default filtered-empty heading while preserving its built-in `Clear filters` recovery button.
  - `CollectionSection`'s `<DataTablePlaceholder>` now forwards `density` so compact tables match placeholder row height on first paint.
- **Narrow form lifecycle observer (`@mechane-ai/elements/forms`):**
  - Exported `FormLifecycleState` (`{ readonly isDirty: boolean; readonly isSubmitting: boolean }`) and exposed optional `onLifecycleChange` on `Form`, `FormDialog` (composed with internal discard confirmation), and `formSurface`, reporting state changes without re-triggering on inline callbacks and resetting to `{ isDirty: false, isSubmitting: false }` on unmount.
- **Integer Y-axis ticks on count `BarChart` (`@mechane-ai/elements/charts/cartesian`):**
  - Added optional `integerTicks?: boolean` and `minTickStep?: number` to `BarChart` (and `PlotAxis` / `linearTicks`) so small-count bar charts (such as `domain: [0, 2]`) render whole-number ticks `[0, 1, 2]` instead of fractional ticks.

## 0.142.4

No breaking changes for application code. elements `0.142.4` removes the duplicate `aria-label` from the outer `<section data-mechane-table-section>` wrapper in `tableSectionsSurface` so it no longer collides with the inner `<DataTable>` `role="region"` landmark of the same accessible name under axe-core `landmark-unique`.

## 0.142.3

No breaking changes for application code. elements `0.142.3` fixes duplicate day labels on time-series axes (`timeTicks` accepts an optional `minStep` floor and `timeAxisTicks` steps up to daily boundaries / deduplicates repeated labels for day-only and function formatters without reducing intraday precision) and adds optional `config` to `defineSurface` (`@mechane-ai/elements/extend`) so custom surface factories can pass stable module-level `render` / `placeholder` components without remounting subtrees across rerenders.

## 0.142.2

No breaking changes for application code. elements `0.142.2` adds fixed tabular `ch` widths and end-alignment (`minWidth: '5ch'` on values, `minWidth: '7ch'` on signed deltas, `minWidth: '4ch'` on ranks, `textAlign: 'end'`) to `BenchmarkCell` so values, 72px micro-tracks, vertical baseline ticks, and signed deltas align into straight vertical columns across table rows.

## 0.142.1

No breaking changes for application code. elements `0.142.1` preserves canonical action behavior when tabbed `SingleBody.tools` collapse at narrow widths: `mutate` and `copy` tools stay pinned so they never bypass `MutationButton` confirmation/pending/error handling or `CopyValue` feedback, and collapsed `menu` tools propagate parent `isDisabled` to their flattened items.

## 0.142.0

elements `0.142.0` retires `WorkHeartbeat` from `@mechane-ai/elements/kits/research` and neutralizes public agent-evaluation recipes (`live-run-detail`, `matchup-matrix`, and `replay-workbench`).

### Change

- **`WorkHeartbeat` removed from `@mechane-ai/elements/kits/research`:** Removed `WorkHeartbeat`, `WorkHeartbeatLabels`, `WorkHeartbeatProps`, `WorkHeartbeatState`, `WorkProgress`, and `WorkReportItem`. General research kit exports (`FindingCard`, `LineageGraph`, `MilestonePath`, `SpecimenDiff`, `MotionFigure`, `MotionScene`, `NativeMotionFigure`) remain unchanged.
- **Neutralized agent-evaluation recipes (`recipes/live-run-detail.tsx`, `recipes/matchup-matrix.tsx`, `recipes/replay-workbench.tsx`):** Replaced domain-specific tournament identifiers (`ArenaRun`, `ArenaMatch`, `arenaName`, `blueEntrant`, `redEntrant`) with neutral agent-evaluation types and copy (`EvalRun`, `Matchup`, `suiteName`, `agentA`, `agentB`).

## 0.141.2

No breaking changes for application code. elements `0.141.2` fixes `verifyMechaneDocument` / `verifyMechanePage` to count `SingleBody.tools` (`[data-mechane-view-tools]`) separately from Bar 1 artifact actions (`maxToolbarActions`), adds `identityStatus` to `VISIBLE_LOADING_PROPS` in `mechane-elements-check`, documents the `0.141.0` double-bar document workbench primitives in `use-elements/references/workspace.md`, and removes redundant repeated `facts` from reference recipes.

## 0.141.0

No breaking changes for application code. elements `0.141.0` adds quiet double-bar document workbench primitives: `emphasis?: 'quiet' | 'outline' | 'primary'` and icon-only `presentation: 'icon'` (`⋯` / `◫` with `isPressed` and `hasIndicator`) on page actions, menu item `isSelected`/`meta`/`separatorBefore`, `SingleBody.tools` (hosted in Bar 2's trailing slot with automatic `<= 560px` `⋯` collapse when tabbed, or Bar 1 when untabbed), plain `identityStatus` and `titleOwnership?: 'toolbar' | 'document'` on `WorkbenchPage`, and single-header `navigationStyle?: 'menu'` on `WorkbenchInspectorSpec`.

## 0.139.1

No breaking changes for application code. elements `0.139.1` adds optional `hideToggle?: boolean` to `WorkbenchInspectorSpec` so pages whose top toolbar already owns the inspector toggle can omit the built-in workbench toggle row while keeping controlled inspector opening, closing, and focus restoration.

## 0.139.0

No breaking changes for application code. elements `0.139.0` aligns `OutcomeStripCell` and `StatusMatrix` with mechane's sharp architectural `Matrix` / `MatrixStrip` grid geometry—removing rounded pill corners and hover dead zones in favor of `0px` corners, ultra-tight `1px` surface seams, and crisp `colors.ink` hover framing.

### Adopt

- **Sharp architectural `OutcomeStripCell` (`@mechane-ai/elements/charts/cells`, `tableColumns.outcomeStrip`):**
  - Contiguous `10×24px` zero-gap hit targets wrapping sharp `9×16px` (`borderRadius: 0`) ticks separated by a crisp `1px` surface seam (and sharp `borderRadius: 0` on proportional stacked bars).
  - Hovering or focusing any tick elevates it (`zIndex: 2`) with a crisp `1px` `colors.ink` frame and subtle vertical lift (`scaleY(1.125)`, disabled under `prefers-reduced-motion`) with zero layout shift and zero hover gap across neighbors.
- **Sharp zero-gap `StatusMatrix` grid (`@mechane-ai/elements/charts/matrix`):**
  - `0px` corners on matrix tiles and legend swatches, `borderSpacing: 0` and `0px` cell padding so adjacent cells touch edge-to-edge with zero hover dead zone, separated by a crisp `1px` `colors.surface` seam (and `1px solid colors.line` group dividers).
  - Hovering, focusing, or selecting any tile elevates it (`zIndex: 2`) and frames it cleanly with `0 0 0 1px ${colors.ink}` directly over the seam with zero layout shift.

## 0.138.0

elements `0.138.0` unifies multi-section run breakdown views around real `DataTable` primitives—upgrading `OutcomeStripCell` into the single canonical 24-tick pip/outcome strip with continuous floating hover tooltips, adding compact `38px` density and `tableSectionsSurface` to `@mechane-ai/elements/collections`, right-aligning `tableColumns.benchmark`, and removing the duplicated swim-lane/subject/benchmark machinery from `RunProgressMap`.

### Change

- **`RunProgressMap` swim lanes & subject rows removed (`@mechane-ai/elements/feedback`):** Removed `lanes`, `RunProgressLane`, `RunProgressSubjectRow`, `RunProgressBenchmark`, `RunProgressNumericTone`, `RunProgressSubjectOverflow`, and item-level `groupGapBefore` / `numericTone` from `RunProgressMap` and `runProgressSurface`. Replace multi-section subject/benchmark run breakdowns with `tableSectionsSurface` + `defineTableSection` using `tableColumns.primary`, `tableColumns.outcomeStrip`, and `tableColumns.benchmark` from `@mechane-ai/elements/collections`. `RunProgressMap` retains its lean deterministic `tiles` / `packed` / `cohorts` progress regimes with `FloatingHoverCard`.
- **`OutcomeStripCell` summary mode (`@mechane-ai/elements/charts/cells`):** `outcomeStripLimits.maxInlinePips` increased from `8` to `24`. Categorical strips above `24` items (or `counts`-only) now render a `10px` proportional stacked outcome bar (`data-mechane-outcome-strip="bar"`, `data-outcome-strip-bar=""`, guaranteed `4px` `data-outcome-strip-error-segment=""`) by default instead of inline `24W · 18L` text chips, or the last `24` ticks + `+K` count badge when `overflow="recent"`.

### Adopt

- **Canonical `OutcomeStripCell` (`@mechane-ai/elements/charts/cells`, `tableColumns.outcomeStrip`):**
  - Renders up to `24` continuous uniform `8×16px` ticks inside `12×24px` gap-bridging hitboxes with built-in continuous `FloatingHoverCard` (`90ms` leave grace, `80ms` smooth glide, viewport edge clamping/auto-flip, `Escape`/scroll dismissal, `sr-only` readout).
  - Supports `state: 'complete'`, diverging `numericTone` (`'above' | 'average' | 'below'`) on `'complete'`/`'neutral'` ticks, structured `tooltipTitle` / `tooltipDetail`, and `overflow: 'bar' | 'recent'`.
  - Works seamlessly inside whole-row-clickable `DataTable` rows: link ticks (`href` / `onNavigate`) navigate directly to the item replay without triggering the row link, while non-link ticks and proportional bars stay hoverable above the row trigger and forward clicks to the enclosing `[data-row-action]` row link.
- **`DataTable` compact density & right-aligned `tableColumns.benchmark` (`@mechane-ai/elements/collections`):**
  - Pass `density="compact"` on `DataTable`, `CollectionPage`, `collectionSurface`, or `TableSectionSpec` for crisp `38px` dense list rows (default `'regular'` remains `48px`).
  - `tableColumns.benchmark` aligns flush-right inside its cell so benchmark tracks line up cleanly with trailing numeric summaries.
- **`tableSectionsSurface` & `defineTableSection` (`@mechane-ai/elements/collections`):**
  - Closed full-bleed `Surface<'collection', ParentData>` that stacks divider-separated titled `<DataTable />` sections (optional `meta` caption and right-aligned quiet `action` link, default `hideHeaders: true` and `density: 'compact'`, aligned `200px` primary column across sections, and geometry-matched `<DataTablePlaceholder />`).

## 0.137.0

No breaking changes for application code. elements `0.137.0` replaces flashing bottom readout bars in `RunProgressMap` and `StatusMatrix` with a shared continuous floating hover tooltip and upgrades `RunProgressMap` swim-lane subjects to dense 1-row container-query tracks with gap-bridging micro-pips, group dividers, diverging numeric tinting, and smart overflow above 24 items.

### Adopt

- **Continuous floating hover tooltip (`RunProgressMap` & `StatusMatrix`):** Hovering or focusing tiles, packed cells, subject micro-pips, or matrix cells anchors a portaled floating card (`90ms` leave grace timer across neighbors, `80ms ease-out` glide once open, viewport edge clamping and top-edge auto-flip, `Escape` / scroll dismissal, structured 2-line primary/secondary layout) while keeping an `sr-only` `aria-describedby` readout for screen readers.
- **Dense 1-row `RunProgressMap` subjects & container queries (`@mechane-ai/elements/feedback`):**
  - Uses `containerType: 'inline-size'` (`>= 520px`: single aligned horizontal row `minmax(130px, 200px) minmax(0, 1fr) auto`; `<= 519px`: 2-line compact layout with identity + trailing summary on row 1 and pips spanning row 2).
  - Gap-bridging `12×24px` hit targets around `8×16px` visual micro-pips eliminate dead hover zones between adjacent pips.
  - New optional `RunProgressItem` props: `groupGapBefore` (subtle `6px` divider before a pip group), `numericTone` (`'above' | 'average' | 'below'` diverging tint on `'complete'`/`'neutral'` pips), `tooltipTitle`, and `tooltipDetail`.
  - New optional `RunProgressSubjectRow.overflow` (`'bar' | 'recent'`, default `'bar'` when `items.length > 24`): renders either a `10px` proportional stacked outcome bar with a guaranteed `4px` error notch or the most recent `24` pips plus a `+K` count badge.
  - Swim-lane runs (`lanes`) keep the wrapper title `sr-only` and omit the redundant top wrapper header and top-right summary counts so each lane owns its own heading cleanly.

## 0.136.1

No breaking changes for application code. elements `0.136.1` keeps the `viewportSurface` stage at a single stable React tree position when toggling `rail` between a `ViewportRailSpec` and `null`, preventing iframe or canvas remounts when hiding or showing the side rail.

## 0.136.0

No breaking changes for application code. elements `0.136.0` adds first-class theater layout composition to `viewportSurface` (`aspectRatio: 'intrinsic'`, height-matched scrollable `rail`, and full-width `below` slots) so replay and media pages can pair a stage, an activity/chat feed rail, and a scoreboard underneath cleanly under `--max-unsafe=0` with zero consumer CSS.

### Adopt

- **`viewportSurface` theater layout (`@mechane-ai/elements/content`):**
  - `aspectRatio: 'intrinsic'` (alongside existing `'16/9' | '16/10' | '4/3' | 'fill'` and `'16:9' | '4:3' | '1:1' | '1/1'`): renders the stage in natural unclipped flow height without `position: absolute; inset: 0; overflow: hidden`. Defaults to `'intrinsic'` automatically when `rail` or `below` is supplied unless an explicit aspect ratio is passed; existing callers without `rail`/`below` keep `'fill'`.
  - `rail?: Value<Data, ViewportRailSpec | null | undefined>` (`{ label, header?, body, footer?, width?: 'sm' | 'md' | 'lg' }`): renders a responsive 2-column CSS Grid theater (`minmax(0, 1fr)` + `300px` / `360px` / `420px`, collapsing to `1fr` below `1024px`) with an `<aside aria-label={rail.label}>` that matches the stage's exact height on desktop (and switches to a bounded `440px` scrollable panel on mobile) with fixed header/footer hairlines and an `overflow-y: auto` body. Returning `null` or `undefined` omits `<aside>` so the stage spans full width.
  - `below?: Value<Data, ReactNode>`: renders a full-width unclipped section beneath the stage (and optional rail) for scoreboards, legends, or turn summaries.

## 0.135.0

No breaking changes for application code. elements `0.135.0` completes closed-descriptor composition for multi-scale evaluation pages under `--max-unsafe=0`: adding `statusMatrixSurface`, `runProgressSurface`, `SingleBody.summary` (`metricsSurface`), branded `tableColumns.benchmark` and `tableColumns.outcomeStrip`, and `CollectionSurfaceSpec.actions` with automatic tab-bar hoisting.

### Adopt

- **`statusMatrixSurface(...)`** from `@mechane-ai/elements/charts/matrix` and `@mechane-ai/elements/charts` (and `chartSurface({ chart: 'status-matrix', spec })`): creates an inset opaque `Surface<'chart', ParentData>` wrapping `<StatusMatrix />` with full `report`, `headerStatus`, `density`, `sections`, `cells`, `outcomes`, `selected`, and `onSelectedChange` typing plus automatic `<ChartPlaceholder>` geometry.
- **`runProgressSurface(...)`** from `@mechane-ai/elements/feedback` & **`SingleBody.summary`** (`metricsSurface`): creates an inset opaque `Surface<'progress', ParentData>` wrapping `<RunProgressMap />` with automatic sole-tab heading coordination and cold-start placeholders. Compose `summary: metricsSurface(...)` above `surface: runProgressSurface(...)` inside any `RecordPage` or `WorkspacePage` `SingleBody` (including Overview tabs) with zero `/unsafe` imports.
- **`tableColumns.benchmark` and `tableColumns.outcomeStrip`** from `@mechane-ai/elements/collections`: branded `DataTableColumn<Row>` factories rendering `<BenchmarkCell />` (supporting static or per-row `min`, `max`, `baseline`, and `poolSize`, plus `deltaLabel`, `rankLabel`, and numeric sorting) and `<OutcomeStripCell />` (`strip: (row) => OutcomeStripCellProps`) cleanly under `--max-unsafe=0`.
- **`CollectionSurfaceSpec.actions` (and `selectionActions`)** on `collectionSurface(...)` from `@mechane-ai/elements/collections`: forwards bounded `PageActions` (static or `(data) => PageActions`) to `<CollectionSection />` and hoists them automatically into the `RecordPage` / `WorkspacePage` tab bar (for example, conditional `Errors (N)` buttons).
- **`FocusPage` runtime compatibility for pre-compiled packages:** `FocusPage` keeps its strict TypeScript contract (`body` required, `children` forbidden) while safely rendering pre-compiled callers that still pass `children` without `body` inside the `FocusPage` frame instead of crashing on `body.surface`.

## 0.134.0

No breaking changes for application code. elements `0.134.0` expands `StatusMatrix` (paired sub-rows, compact 10–12 column density, per-row diverging numeric scales, and quiet terminal footer legends), aligns `ChartFrame` host-owned tab rendering with `report` metadata/summaries, adds horizontal swim lanes and quiet completion summaries to `RunProgressMap`, and ships `BenchmarkCell` from `@mechane-ai/elements/charts/cells`.

### Adopt

- **`StatusMatrix` paired sub-rows, compact density, diverging numeric scales, and quiet terminal legend:**
  - Group contiguous sub-rows with `groupId`, `groupLabel`, `groupSecondary`, `subLabel`, `groupSummary`, and `subSummary` while preserving single-tab-stop arrow navigation across sibling rows.
  - Set `density="compact"` for 8–12 column matrices inside desktop viewports without horizontal scroll.
  - Configure per-row or per-section `numericScale` (`{ baseline, min, max, palette: 'diverging' | 'sequential' }`) to tint numeric scores relative to a baseline while keeping ink text contrast accessible.
  - Terminal 0-error matrices omit idle `Running`, `Queued`, `Retrying`, `Failed`, and `Canceled` legend items automatically.
- **Frameless host-owned `ChartFrame` with `report`:** When a chart is the sole surface of a named tab (`useIsTabSoleSurface()`), `ChartFrame` keeps the title screen-reader-only and omits the outer card border while still rendering `report.summary`, `report.meta`, and `actions` cleanly.
- **`RunProgressMap` horizontal swim lanes and quiet completion summaries:** Pass `lanes` with `subjects` micro-pips (and optional inline `benchmark` tracks), `cohorts`, or deterministic `tiles`/`packed` bodies separated by hairline dividers. Zero-count summary items are omitted, and completed 0-error runs suppress `N / N done` (optionally showing `completeSummary`).
- **`BenchmarkCell` (`@mechane-ai/elements/charts/cells`):** Compact zero-CLS table cell combining a formatted value, a `72×14px` Tufte micro-track over `[min, max]` with a vertical `baseline` tick and signed dot, and optional `deltaLabel` and `rankLabel`.

## 0.133.0

No breaking changes for application code. elements `0.133.0` adds the authoring-only `@mechane-ai/elements/extend` SDK
and compiled StyleX merge artifacts for wrapper design systems (such as `@softmax-universe/toolbox-ui`), exposes
programmatic Node/Bun `@mechane-ai/elements/check` and `@mechane-ai/elements/catalog` entries, moves the elements
repository toolchain to Bun as the default package manager (published packages remain compatible with Bun, pnpm, and
npm), and hardens release packaging and verification.

### Adopt

- **Authoring-only extension SDK (`@mechane-ai/elements/extend`)** for wrapper design systems:
  - Exports `defineSurface`, `defineTableColumn`, `defineDetailItem`, and `ExtensionChartFrame` so a domain wrapper
    package can author closed surfaces, branded table columns, branded detail items, and chart frames that integrate
    cleanly with `CollectionPage`, `RecordPage`, `WorkspacePage`, `WorkbenchPage`, and `FocusPage`.
  - Ships `@mechane-ai/elements/extend/stylex-rules.json` and `@mechane-ai/elements/extend/base.css` alongside
    `/tokens.stylex` and `/constants.stylex` so wrapper design systems can merge their StyleX rules with elements into
    one compiled stylesheet and keep downstream applications free of any StyleX compiler.
  - Forbidden in ordinary application source code (`mechane-elements-check` rejects direct `@mechane-ai/elements/extend`
    imports in app code).
- **Programmatic tooling exports (`@mechane-ai/elements/check` and `@mechane-ai/elements/catalog`)** for Node and Bun
  scripts, CI gates, and custom lint harnesses (`checkElementsPaths`, `runCheckCli`, `lookup`, `enrichRecipe`,
  `enrichExport`, `runCatalog`).
- **Bun-first CLI & repository workflows.** Documentation and skills default to `bun add`, `bunx mechane-elements-check`,
  and `bunx mechane-elements-catalog`, while published `@mechane-ai/elements` packages continue to work cleanly with Bun,
  pnpm, and npm.

## 0.132.0

elements `0.132.0` unifies all five page archetypes under one closed-descriptor grammar with private `WeakMap` surfaces
and automatic skeletons, introduces `MechaneApp` and coupled `AppShell` navigation, enforces unconditional chart chrome
and first-class `Matrix` actions, brands `TableColumn` and `DetailItem`, adds nullable `rowAction`, `useReadAll`, and
`readAfter`, deletes `StagePipeline`, owns global CSS completely, and expands AST and DOM enforcement.

### Breaking changes

- **Unified 5-page closed-descriptor grammar (`CollectionPage`, `RecordPage`, `WorkspacePage`, `WorkbenchPage`, `FocusPage`).**
  - `RecordPage.View` is promoted to `RecordPage` from `@mechane-ai/elements/layout`.
  - All five pages share identical top-level slots: `title`, `read`, `actions`, `status`, `alert`, and `body`.
  - Legacy slots are removed and rejected at compile time (`?: never`) and by `mechane/closed-page-body`: `children`,
    `content`, `items`, `bleed`, `metrics`, `hero`, `placeholder`, `description`, `aside`, `banner`, and `header`.
  - Page bodies accept only opaque `Surface<Kind, Data>` descriptors (`collectionSurface`, `detailsSurface`,
    `metricsSurface`, `chartSurface`, `matrixSurface`, `formSurface`, `readingSurface`, `viewportSurface`,
    `conversationSurface`, `workbenchSurface`). There are no `*(node: ReactNode)` overloads. Delete manual
    `placeholder` JSX—every surface automatically derives its own geometry-matched loading skeleton.
  - `SingleBody` accepts `{ kind: 'single', surface, facts?, properties? }` (`facts`: 0–4 inline facts via `UpToFour`;
    `properties`: `detailsSurface`).
  - `TabbedBody` (`{ kind: 'tabs', label, tabs: TwoOrMore<{ id, label, body }> }`) and `RouteTabsBody`
    (`{ kind: 'route-tabs', label, tabs, selectedId, onNavigate?, body }`) unify tab shapes (`body` replaces
    `content`/`bleed`/`outlet`) and forbid `facts` and `properties` above the tab bar.
- **Coupled `AppShell` navigation, internal `NavigationRail`, and `SidebarSwitcher` without `eyebrow`.**
  - Replace disconnected `AppShell` `rail`, `sidebar`, and `sidebarHeader` props with coupled
    `navigation: { kind: 'single', area } | { kind: 'areas', areas: TwoOrMore<AppArea>, currentAreaId }`, `scope`, and
    `accountFooter`—or adopt `MechaneApp` as the single root.
  - `NavigationRail` is now internal.
  - `SidebarSwitcher` drops `eyebrow` (derived automatically from shell `appName` with deduplication).
- **Removed `hideTitle` across all charts.** Standalone charts always render `ChartHeading` matching `CollectionSection`
  chrome. Only internal `ChartHeaderOwnerContext` from a real sole-surface tab or article figure suppresses it.
- **Branded `TableColumn<Row>` (`DataTableColumn<Row>`) and `DetailItem`.**
  - Plain object literal column definitions are rejected at compile time (`[TABLE_COLUMN_BRAND]`). Build every column
    with `tableColumns.*` (or audited `tableColumns.unsafeCell` with a static `reason` >= 10 chars).
  - Plain object literal detail items are rejected; build every item with `detailItems.*`.
- **Deleted `StagePipeline`.** Replace with the calm Linear/Vercel/GitHub Actions live run-jobs pattern: `RecordPage`
  `status` + inline `facts` (Completed, Elapsed) + `collectionSurface` of jobs/matches with nullable `rowAction.href` +
  `detailsSurface` `rawPayload`, keeping execution state separate from win/loss outcomes.
- **Cleaned `PageAction`.** Removed `appearance: 'link'`, `trailingIcon`, and toolbar `variant`/`tone` overrides.
- **`WorkbenchPage` / `workbenchSurface` inspector rail defaults to closed.** Pass explicit disclosure state only when
  needed; `viewportSurface` and `conversationSurface` replace raw JSX children inside workbenches.
- **Zero consumer CSS (`@mechane-ai/elements/styles.css` ships global `@layer reset`).** Delete local `.css` files,
  custom `<style>` tags, inline `style`, style overrides, and consumer `data-mechane-*` attributes. `mechane-elements-check`
  rejects them via `no-consumer-stylesheet`, `no-consumer-style-authoring`, `no-style-override`, `no-style-injection`,
  and `no-reserved-markers`.

### Adopt

- **`MechaneApp` single application root** from `@mechane-ai/elements/layout` — owns `ThemeProvider`, `Toaster`,
  `SkipLink`, `LoadingScope` (keyed by `route.key`), `document.title`, and `areas` navigation (`route.areaId === null`
  renders `FocusPage` cleanly without nesting `<main>`).
- **Nullable `rowAction` (`ItemAction<Row>`)** — `{ kind: 'navigation', href: (row) => string | null }`: returning
  `null` renders a plain non-interactive row (zero hover/link) and activates in place once ready.
- **`tableColumns.bar` and `tableColumns.progress`** from `@mechane-ai/elements/collections` for inline magnitude bars
  and job/task progress columns with automatic numeric sorting.
- **Honest multi-read composition (`useReadAll` and `readAfter`)** from `@mechane-ai/elements/feedback` — `useReadAll`
  enforces atomic last-complete-group retention with immediate clear on `resourceKey` change or `kind: 'forbidden'`;
  `readAfter` chains dependent reads cleanly without premature verdicts.
- **Upgraded `Matrix` & `matrixSurface`** from `@mechane-ai/elements/charts` — defaults to `cellValues="auto"`, applies
  `axisLabel ?? label` in both `values` and `strip` modes, supports `cell.ariaLabel`, and adds `cellAction`, `rowAction`,
  and `columnAction` (`ItemAction`, mutually exclusive with `selected`/`onSelectedChange`).
- **Expanded AST (34 rules) & DOM/route verification** — `mechane-elements-check` adds `no-consumer-stylesheet`,
  `no-consumer-style-authoring`, `no-style-override`, `no-style-injection`, `no-reserved-markers`, `closed-page-body`,
  and `no-compound-nav-label`; `verifyMechaneDocument` adds `unowned-page-content`, `surface-owner-mismatch`,
  `unexpected-nested-surface`, `chart-header-owner-missing`, `invalid-summary-content`, `rail-sidebar-area-mismatch`,
  and `toolbar-action-appearance`; `verifyMechaneRoutes` clicks rail areas automatically.

## 0.130.0

elements `0.130.0` completes full interaction ownership across forms, atomic collection queries, unified actions, stable-tree
reads, scoped bulk selection, workbench focus return, `ReadState`-native charts, provenance-aware AST guardrails, and
single-path canonical catalog lookup.

### Breaking changes

- **Closed tab selection & route-tab split on `WorkspacePage` and `RecordPage.View`.** Local `kind: 'tabs'` tabs no
  longer accept `href`—use `kind: 'route-tabs'` with `tabs: [{ id, label, href }]`, `selectedId`, `onNavigate`, and
  `outlet` for router-backed tabs. Controlled `kind: 'tabs'` with `selectedId` now requires `onSelect` (or `onSelectTab`)
  at compile time so inert tabs are rejected statically.
- **`TimeSeries` (`LineChart` / `AreaChart`) requires `rangeStep` when `onRangeChange` is provided.** Supply a finite
  positive `rangeStep` (in domain units) whenever interactive range selection is enabled.
- **Public `RouteLinkProps` locks `style`, `className`, and `render` (`?: never`).** Use `RouteLink`, `TextLink`, or
  `NavigationLink` without overriding styles or render props.
- **`consequence: 'destructive'` requires `confirm` at compile time, and synchronous callbacks use `SyncVoid`.**
  Destructive `Action` / `MutateAction` / `MutationButton` / `Form` / `FormDialog` / `CollectionBulkAction` callers must
  supply `confirm: ActionConfirmation`. Synchronous callbacks (`local.onAction`, `navigation.onNavigate`, tab `onSelect`)
  reject `async` functions statically.

### Adopt

- **Host-owned edit transactions (`Form`, `FormDialog`, `FormField.*`, `ComboboxControl`)** from
  `@mechane-ai/elements/forms` — built-in `recordKey` draft reconciliation across refreshes, synchronous double-submit
  lock, client + server `field-errors` focus return in DOM order, `FormDialog` dirty-dismiss protection, and destructive
  `confirm` integration.
- **Atomic `CollectionQuery` (`mode: 'atomic'`) + `createQueryCodec`** from `@mechane-ai/elements/collections` — eliminates
  stale-closure search/filter/clearAll races, resets `page: 1` / `offset: 0` atomically, emits `'replace' | 'push'`
  history hints, and round-trips/sanitizes `URLSearchParams`.
- **Real local sorting (`sortTableRows`), `detailItems.*`, & scoped bulk selection snapshots** from
  `@mechane-ai/elements/collections` — `mode: 'local'` sorts `tableColumns.*` columns natively, `detailItems.*` mirrors
  every `tableColumns.*` formatter for `<Details>`, and `selectionActions` captures an immutable `SelectionSnapshot` via
  `createSelectionSnapshot` when confirmation opens.
- **Stable-tree `ReadView` + `resourceKey` & `ReadState`-native charts** — `ReadView` keeps mounted trees and drafts
  alive across refreshes while flushing stale data when `resourceKey` changes; charts accept `read: ReadState<Data>`
  natively and suppress duplicate visible titles automatically inside named tabs via `TabSoleSurfaceContext`.
- **Workbench inspector return & `/unsafe/plot` escape hatch** — `Workbench` / `WorkbenchPage` renders a compact
  inspector Back button and restores focus on close; low-level plot kernel exports are available at
  `@mechane-ai/elements/unsafe/plot` (with `./charts/plot` kept as a deprecated alias), and `unsafeCell` plus raw
  compound `Field`, `Dialog`, `AlertDialog`, and `Combobox` are exported from `@mechane-ai/elements/unsafe`.
- **Provenance-aware AST checks, interaction verifiers & 1-path catalog** — `mechane-elements-check` tracks aliased and
  namespace imports, counts `/unsafe/plot` and `tableColumns.unsafeCell` toward `--max-unsafe`, and adds
  `no-duplicate-descriptor-id` and `no-async-sync-action`; `@mechane-ai/elements/verify` adds `verifyMutationLock`,
  `verifyDraftRetention`, and empty-DOM/inert-tab checks in `verifyMechaneRoutes`; `mechane-elements-catalog` returns
  one canonical safest path by default (use `--all` for alternatives).

## 0.120.0

No breaking changes. elements stamps recurring application ergonomics directly into host primitives: symmetric
`MutationButton` / `useMutationAction` / `PageAction { kind: 'mutate' }` writes, unclearable-proof `CollectionFilters`
with `"Clear all"` and automatic `filteredEmpty`, zero-boilerplate `AppShell` `SkipLink`, `RouteLink` / `NavigationLink`
`onNavigate`, `useOptionalTheme()`, typed quantitative `tableColumns.{percent,ratio,duration,currency}`, collapsed
`<Details rawPayload={...} />`, `verifyMechaneRoutes` / `assertMechaneRoutes`, expanded `no-ephemeral-page-fetch`, and
concrete `Fix:` diagnostics across every `mechane-elements-check` rule.

### Adopt

- **Symmetric UI writes (`MutationButton`, `useMutationAction`, `PageAction { kind: 'mutate' }`)** from
  `@mechane-ai/elements` and `@mechane-ai/elements/feedback` — built-in pending lock, double-submit prevention, optional
  `ConfirmDialog` with inline error capture, error toast on unconfirmed failures, and `successToast` on completion.
- **Unclearable-proof `CollectionFilters` & automatic `filteredEmpty`** — filters missing an option matching
  `defaultValue` automatically prepend `{ value: group.defaultValue, label: 'All' }`; active multi-constraint filters
  render a quiet `"Clear all"` button; `CollectionPage` and `CollectionSection` render a default `"No matching items"`
  `EmptyState` with `"Clear filters"` whenever `filteredEmpty` is omitted.
- **Zero-boilerplate `AppShell`, `RouteLink` / `NavigationLink`, & `useOptionalTheme`** — `AppShell` defaults
  `mainId="app-content"` and renders `<SkipLink>` automatically (opt out with `hideSkipLink={true}`); `RouteLink`,
  `TextLink`, and `NavigationLink` accept `onNavigate` with automatic modified-click guards; `useOptionalTheme()` from
  `@mechane-ai/elements/theme` returns `ThemeContextValue | null` without throwing outside `ThemeProvider`.
- **Quantitative `tableColumns` formatters (`percent`, `ratio`, `duration`, `currency`)** from
  `@mechane-ai/elements/collections` — right-aligned `tabular-nums`, automatic numeric `sortValue`, `—` on null, and a
  dev/test `RangeError` guard on `tableColumns.percent` when `|value| > 1` on default `'0-1'` scale.
- **Collapsed `<Details rawPayload={record} />`** from `@mechane-ai/elements/collections` — tucks `<JsonViewer allowRawToggle />`
  inside a collapsed disclosure below details rows instead of a top-level `"Raw JSON"` tab.
- **Route matrix verifier & actionable `Fix:` diagnostics** — `verifyMechaneRoutes` / `assertMechaneRoutes` from
  `@mechane-ai/elements/verify`, expanded `mechane/no-ephemeral-page-fetch` flagging raw `fetch(...)` anywhere in
  `pages/` or `components/`, and concrete `Fix:` guidance on every `mechane-elements-check` rule.

## 0.110.0

elements locks top page toolbars to a single `48px` row with zero navbar badge soup, adds `SidebarSwitcher` and
rail-free `AppShell.sidebarFooter={{ menu }}`, switches non-virtualized tables to intrinsic header-fitting layout with
automatic opposing-alignment gutters and `tableColumns.metric`, fixes `MetricGrid` detail clipping, adds compile-time
`NonLoadingLabel` guards, and expands `mechane-elements-check` (22 rules) and `@mechane-ai/elements/verify`.

### Breaking changes

- **Removed `status`, `meta`, and `scopeControl` from page top navbars.** `WorkspacePage`, `CollectionPage`,
  `CollectionSection`, `RecordPage.View`, and `WorkbenchPage` no longer accept `status`, `meta`, or `scopeControl` in
  the sticky `48px` toolbar. Move record metadata (`Status`, `Badge`, `Timestamp`, `CopyValue`) into a `Details` block
  inside the record body or first tab, and move global scope pickers into `SidebarSwitcher` inside
  `AppShell.sidebarHeader`. `Freshness` stays silent while `state: 'live'` and surfaces quietly when degraded.
- **Removed `AppShell.sidebarControls`.** Replace `SidebarBrand` + `sidebarControls` select stacks with
  `SidebarSwitcher` in `AppShell.sidebarHeader`.
- **Compile-time `NonLoadingLabel` guard on titles.** `WorkspacePage.title`, `CollectionPage.title`,
  `CollectionSection.title`, `RecordPage.View` `title`, `ChartPlaceholder.title`, and `EmptyState.title` reject literal
  `"Loading…"`, `"Checking…"`, and `"Fetching…"` strings at compile time.
- **Bare `<DataTable>` defaults to `hideCaption = true`.** Pass `showCaption` to opt into a visible caption bar.

### Adopt

- **`SidebarSwitcher` and rail-free `AppShell.sidebarFooter={{ menu }}`** from `@mechane-ai/elements/layout` so
  single-area apps keep the full `240px` sidebar width without a 1-icon `NavigationRail`.
- **`tableColumns.metric`** from `@mechane-ai/elements/collections` for pre-formatted quantitative ratios/units
  (`"18 / 18"`, `"62.5% (±11%)"`, `"42ms"`) with right-aligned tabular numerals and optional `sortValue`.
- **Optional `CollectionSection.title` & chart `hideTitle`** inside named tabs so tab panels never repeat the tab label,
  plus automatic control hoisting in `summary-and-surface` tabs.
- **New AST & DOM guardrails:** `mechane/no-visible-loading-copy`, `mechane/no-narrating-ui-copy`,
  `mechane/no-header-badge-soup`, `mechane/max-table-columns`, `mechane/max-metric-grid-items`, and
  `mechane/concise-ui-labels`, plus `toolbar-wrapped`, `toolbar-badge-soup`, `visible-loading-text`,
  `raw-snake-case-label`, `table-too-many-columns`, `multiple-metric-grids`, `duplicate-tab-heading`, and
  `metric-detail-too-long` in `@mechane-ai/elements/verify`.

## 0.100.0

elements unifies top full-width sticky tabs across `WorkspacePage` and `RecordPage.View`, makes entity table rows
clickable by default (`rowAction` required), ships `ThemeProvider`, `JsonViewer allowRawToggle`, `DetailsPlaceholder`,
`ConversationPlaceholder`, `FieldPlaceholder` (in `/feedback`), a canonical Tenet `0.50.1` downstream contract template,
and expands `mechane-elements-check` (16 rules + `--max-unsafe=<N>`) and `@mechane-ai/elements/verify`
(`verifyNavigationNoFlash` / `assertNoNavigationFlash`, `table-secondary-too-long`, `tab-bar-not-top-level`,
`flush-tab-to-full-bleed-gap`, `cell-alignment-mismatch`).

### Breaking changes

- **`rowAction` is required on `CollectionPage`, `CollectionSection`, and `DataTable`.** Pass `rowAction={{ href }}`
  (preferred full-page `RecordPage.View` drill-down) or `rowAction={{ onAction }}` for entity tables, or opt out
  explicitly with `rowAction={{ mode: 'static', reason: '…' }}` for static reference tables.
- **Unified top full-width sticky tabs on `RecordPage.View` (zero content above tabs).** When `RecordPage.View` uses
  `body.kind: 'tabs'` or `'route-tabs'`, `description`, `metrics`, and `hero` are disallowed at the type level so the
  tab bar sits flush beneath the top breadcrumb toolbar (`backLabel / title`, `meta`, `status`, `freshness`, `actions`).
  Move overview metrics or media into the first tab. Each tab supports `bleed?: 'inset' | 'full' | 'reading'`.
- **Automatic `CollectionSection` tab-bar control hoisting.** A `CollectionSection` rendered inside a tabbed
  `WorkspacePage` or `RecordPage.View` automatically portals its Find, Filters, and actions into the parent tab bar and
  hides its redundant title row (set `showHeader` to opt out).

### Adopt

- **`ThemeProvider`, `useTheme`, and `applyDocumentTheme` from `@mechane-ai/elements/theme`.** Persists
  `'system' | 'light' | 'dark'` preference and keeps `document.documentElement` synchronized for portaled overlays.
- **`JsonViewer allowRawToggle` and `defaultView="tree" | "code"`** from `@mechane-ai/elements/content`.
- **Domain placeholders:** `DetailsPlaceholder` (`/collections`), `ConversationPlaceholder` (`/ai`), and
  `FieldPlaceholder` (`/feedback`).
- **Expanded static & DOM guardrails:**
  - `mechane-elements-check --max-unsafe=<N>` ratchets `/unsafe` imports downward during migration, and adds
    `mechane/no-prose-in-table-secondary`, `mechane/no-ephemeral-page-fetch`, `mechane/no-adhoc-layout-classname`, and
    `mechane/no-raw-html-controls`.
  - `@mechane-ai/elements/verify` adds `verifyNavigationNoFlash` / `assertNoNavigationFlash` for cached route revisit
    tests (`@tanstack/db` / `@tanstack/query-core`), plus `table-secondary-too-long`, `tab-bar-not-top-level`,
    `flush-tab-to-full-bleed-gap`, `cell-alignment-mismatch`, `too-many-toolbar-actions`, `nested-page-archetype`, and
    `panel-wrapping-data-surface`.
- **Canonical Tenet `0.50.1` contract template:** copy
  `node_modules/@mechane-ai/elements/templates/contract/CONTRACT.md` to `.contracts/mechane-elements/CONTRACT.md` in
  downstream apps.

## 0.90.0

elements consolidates page composition around closed archetypes (`WorkspacePage`, `RecordPage.View`, `WorkbenchPage`,
`CollectionPage`, `CollectionSection`, `FocusPage`), introduces `Freshness`, `ConfirmDialog`, `LinkCard`, and
`ActionCallout`, expands `ChartGrid` and `tableColumns`, demotes 24 low-level/compound primitives to
`@mechane-ai/elements/unsafe`, and upgrades `mechane-elements-check` to an `oxc-parser` AST analyzer with 11 semantic
rules alongside synchronous `verifyMechaneDocument` for Vitest/JSDOM.

### Breaking changes

- **Demoted 24 low-level/compound exports to `@mechane-ai/elements/unsafe`.** Each JSX component in `/unsafe` requires a
  concrete `reason` prop (at least 10 characters, non-trivial).

  | Previous entry | Removed export                                                                                                                                   | Preferred replacement                                                                                                                             | Escape hatch (`@mechane-ai/elements/unsafe`)                                                                                                                                                          |
  | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `/layout`      | `RecordPage.Layout`, `Body`, `Content`, `Header`, `Aside`                                                                                        | `RecordPage.View` (`read`, `hero`, `aside`, `actions`, `status`, `freshness`, `tabs`, `route-tabs`)                                               | `UnsafeRecordPage`                                                                                                                                                                                    |
  | `/layout`      | `FigureGrid`                                                                                                                                     | `ChartGrid` from `/charts` (`layout="auto" \| "2-up" \| "hero-aside" \| "3-up"`, `title`)                                                         | `UnsafeFigureGrid` (`reason`)                                                                                                                                                                         |
  | `/layout`      | `Resizable`, `ViewStack`                                                                                                                         | `Workbench` / `WorkbenchPage`, `WorkspacePage` `tabs` / `route-tabs`                                                                              | `UnsafeResizable`, `UnsafeViewStack` (`reason`)                                                                                                                                                       |
  | `/navigation`  | `ContentTabs`                                                                                                                                    | `RecordPage.View` (`tabs` / `route-tabs`) or `WorkspacePage` (`tabs` / `route-tabs`)                                                              | `UnsafeContentTabs` (`reason`)                                                                                                                                                                        |
  | `/collections` | `Inspector`                                                                                                                                      | `WorkbenchPage` / `Workbench` (`inspector` slot) or full-page `RecordPage.View`                                                                   | `UnsafeInspector` (`reason`)                                                                                                                                                                          |
  | `/collections` | `CollectionFilterChips`, `DisplayOptions`, `CollectionPagination`, `CollectionScroll`, `CollectionEnd`, `ListFooter`, `DataTableTextPlaceholder` | `CollectionPage` / `CollectionSection` (`pagination`, `endContent`, `window`), `DataTablePlaceholder`                                             | `UnsafeCollectionFilterChips`, `UnsafeDisplayOptions`, `UnsafeCollectionPagination`, `UnsafeCollectionScroll`, `UnsafeCollectionEnd`, `UnsafeListFooter`, `UnsafeDataTableTextPlaceholder` (`reason`) |
  | `/collections` | `FilterChips` (colliding re-export)                                                                                                              | `FilterChips` from `@mechane-ai/elements` (root)                                                                                                  | —                                                                                                                                                                                                     |
  | `/feedback`    | `AsyncRegion`, `ContentReveal`, `Skeleton`, `SkeletonText`, `Spinner`, `ButtonPlaceholder`, `FieldPlaceholder`                                   | `ReadView` / `ReadState<T>`, `WorkspacePagePlaceholder`, `ChartPlaceholder`, `DataTablePlaceholder`, `Metric isLoading`, `RecordPage.View` `read` | `UnsafeAsyncRegion`, `UnsafeContentReveal`, `UnsafeSkeleton`, `UnsafeSkeletonText`, `UnsafeSpinner`, `UnsafeButtonPlaceholder`, `UnsafeFieldPlaceholder` (`reason`)                                   |
  | `.` (root)     | `Columns`, `Prose`, `IconLink`                                                                                                                   | `ChartGrid`, `MetricGrid`, `ReadingColumn`, `LinkCard`, `RouteLink`, `PageAction` (`navigate`)                                                    | `UnsafeColumns`, `UnsafeProse`, `UnsafeIconLink` (`reason`)                                                                                                                                           |
  | `.` (root)     | `PanelProps`, `SectionHeadingProps` (orphaned types)                                                                                             | `UnsafePanelProps`, `UnsafeSectionHeadingProps` from `/unsafe`                                                                                    | `UnsafePanelProps`, `UnsafeSectionHeadingProps`                                                                                                                                                       |
  | `/forms`       | `Select`                                                                                                                                         | `SelectControl` (finite strings) or `Combobox` (searchable / large sets)                                                                          | `UnsafeSelect`                                                                                                                                                                                        |

- **Typed `actions` on `CollectionPage` and `CollectionSection`.** Untyped `actions?: ReactNode` was removed. Pass a
  single `action?: PageAction` or a bounded 1–3 tuple `actions?: PageActions`, plus `status`, `freshness`, and
  `selectionActions`.
- **Compile-time `NonRefreshLabel` ban on `PageAction`.** Labels beginning with `Refresh`, `Reload`, or `Refetch` (up to
  2 words) are now rejected at compile time in addition to runtime assertions and `mechane-elements-check`. Use
  `Freshness` (`freshness` prop) for live status and stale/offline `Retry`.

### Migration snippets

```tsx
// Before: RecordPage compound parts + manual AsyncRegion
import { AsyncRegion } from '@mechane-ai/elements/feedback';
import { RecordPage } from '@mechane-ai/elements/layout';

<RecordPage.Layout backLabel="Runs" backHref="/runs">
  <RecordPage.Body>
    <RecordPage.Content>
      <RecordPage.Header title={run?.name} isLoading={isPending} />
      <AsyncRegion state={state} placeholder={placeholder} label="Loading run">
        {content}
      </AsyncRegion>
    </RecordPage.Content>
    <RecordPage.Aside label="Properties">{aside}</RecordPage.Aside>
  </RecordPage.Body>
</RecordPage.Layout>;

// After: RecordPage.View with built-in ReadState, aside, freshness, and bounded actions
import { RecordPage } from '@mechane-ai/elements/layout';

<RecordPage.View
  backLabel="Runs"
  backHref="/runs"
  read={runRead}
  placeholder={placeholder}
  render={(run) => ({
    title: run.name,
    freshness: runFreshness,
    actions: [
      { kind: 'copy', label: 'Copy ID', value: run.id },
      {
        kind: 'destructive',
        label: 'Delete run',
        confirmTitle: 'Delete run?',
        confirmDescription: `This permanently removes ${run.name}.`,
        requireTypedMatch: run.name,
        onConfirm: () => deleteRun(run.id),
      },
    ],
    aside: { label: 'Properties', content: aside },
    body: { kind: 'single', content: content(run) },
  })}
/>;
```

```tsx
// Before: FigureGrid + ToneScope + ChartLink
import { ChartLink, ToneScope } from '@mechane-ai/elements/charts';
import { FigureGrid } from '@mechane-ai/elements/layout';

<ToneScope ids={ids}>
  <ChartLink>
    <FigureGrid layout="2-up">{charts}</FigureGrid>
  </ChartLink>
</ToneScope>;

// After: ChartGrid owns layout presets, title, ToneScope, and ChartLink
import { ChartGrid } from '@mechane-ai/elements/charts';

<ChartGrid layout="2-up" title="Training dynamics" ids={ids}>
  {charts}
</ChartGrid>;
```

```tsx
// Before: untyped CollectionPage actions + manual ReadState adapter
<CollectionPage
  title="Runs"
  actions={<Button onClick={onCreate}>New run</Button>}
  read={toCollectionRead(runsRead)}
  {...tableProps}
/>;

// After: typed PageActions, Freshness, selectionActions, and direct ReadState
<CollectionPage
  title="Runs"
  read={runsRead}
  freshness={runsFreshness}
  actions={[{ kind: 'create', label: 'New run', onAction: onCreate }]}
  selectionActions={[{ kind: 'export', label: 'Export selected', onAction: onExportSelected }]}
  {...tableProps}
/>;
```

### Adopt

- **`WorkspacePage` upgrades** (`@mechane-ai/elements/layout`): bounded 1–3 typed `actions`
  (`create | navigate | export | copy | menu | action | destructive` with built-in `ConfirmDialog`), `status`,
  `freshness`, `breadcrumbs`, `scopeControl`, `bleed: 'inset' | 'full' | 'reading'`, `body.kind: 'route-tabs'` (for
  router `<Outlet />` layout routes), and `WorkspacePagePlaceholder` for zero-CLS cold shells.
- **`WorkbenchPage` and `WorkbenchScroll bleed="inset"`** (`@mechane-ai/elements/layout`): full-height workbench page
  shell with standard top toolbar chrome (`title`, `back`, `status`, `freshness`, typed `actions`).
- **`RecordPage.View` upgrades** (`@mechane-ai/elements/layout`): built-in `read: ReadState<Data>` + `placeholder` +
  `render`, `hero` media/replay slot, `aside`, `actions` (1–3), `status`, `freshness`, controlled `tabs` (`selectedId` /
  `onSelectTab`), and `route-tabs`.
- **`CollectionPage` and `CollectionSection` upgrades** (`@mechane-ai/elements/collections`): `CollectionPage back`,
  `CollectionSection layout="fill"` (viewport-fill inside tabbed shells), `selectionActions`, `status`, `freshness`, and
  direct `ReadState<ReadonlyArray<Row>>` support in `read`.
- **`Freshness` and `FreshnessState`** (`@mechane-ai/elements/feedback`): quiet live-data indicator
  (`live | syncing | reconnecting | stale(onRetry) | offline(onRetry)`) where `onRetry` is type-impossible while live or
  syncing.
- **`ReadView` stale-data failure banner, `mapReadState`, and `combineReadStates`** (`@mechane-ai/elements/feedback`):
  failed background refreshes surface an inline non-blocking failure banner with `Retry` above retained data instead of
  dropping the error silently.
- **`ConfirmDialog`** (`@mechane-ai/elements/overlays`): closed declarative confirmation modal with optional
  `requireTypedMatch`.
- **`LinkCard` and `ActionCallout`** (`@mechane-ai/elements`): flat destination card and inline attention/decision strip
  replacing generic bordered `Panel` containers.
- **`ChartGrid`** (`@mechane-ai/elements/charts`): `layout="auto" | "2-up" | "hero-aside" | "3-up"`, optional `title` /
  `description`, and built-in `ToneScope` + `ChartLink`.
- **`tableColumns` upgrades** (`@mechane-ai/elements/collections`): `timestamp` (`format: 'relative'`, `tooltip`),
  `status` (`variant: 'status' | 'badge'`) + `badge`, `number` (`format`, `secondary`), `identifier`, per-row
  `copyLabel` on `copyId`, `shouldTruncate`, and `unsafeCell` (`reason`).
- **Automatic `QueryFrameContext` reset** inside `Dialog.Popup` and `Popover.Popup` so tables and controls in overlays
  never collide with an enclosing collection frame.
- **`oxc-parser` AST `mechane-elements-check`** (11 semantic rules: `no-refresh-button` including `aria-label` / `title`
  / refresh icons, `max-blocks-per-view`, `no-detached-table-query`, `no-panel-card-bloat` full ancestor walk,
  `no-unsafe-import`, `no-unsafe-without-reason` >=10 chars + aliased imports, `no-inline-style` including variables,
  `no-segmented-control-overcrowded`, `no-dual-controlled-props`, `no-nested-page-archetypes`, and
  `no-ui-sdk-alongside-elements`).
- **`@mechane-ai/elements/verify` upgrades**: synchronous `verifyMechaneDocument(root?, options?)` for Vitest/JSDOM
  tests, new checks `table-in-inset-bleed`, `chart-in-full-bleed`, and `segmented-control-overcrowded`, plus fixed
  nested block counting and `RecordPage` bleed handling.

## 0.80.0

elements locks page composition to five closed archetypes (`CollectionPage`, `RecordPage`, `WorkspacePage`, `Workbench`,
`FocusPage`), makes `DataTable` strictly static, moves legacy low-level layout and query primitives to
`@mechane-ai/elements/unsafe` (with a required `reason` prop), bans manual Refresh buttons, and ships executable static
and Playwright verification gates.

### Breaking changes

- **Closed 5 page archetypes & removed low-level primary exports.** Low-level layout, card, tab, drawer, and standalone
  collection-query exports were removed from primary entry points and moved to `@mechane-ai/elements/unsafe` with
  `Unsafe*` prefixes (and a mandatory non-empty `reason` prop on every JSX component).

  | Previous entry | Removed export          | Preferred replacement                                                                   | Escape hatch (`@mechane-ai/elements/unsafe`) |
  | -------------- | ----------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------- |
  | `/layout`      | `PageLayout`            | `WorkspacePage`, `CollectionPage`, `RecordPage`, `Workbench`, or `FocusPage`            | `UnsafePageLayout` (`reason`)                |
  | `/layout`      | `PageSection`           | `WorkspacePage` (`single`, `summary-and-surface`, or `tabs`) / `CollectionSection`      | `UnsafePageSection` (`reason`)               |
  | `/layout`      | `PageInset`             | Intrinsic insets (`WorkspacePage` `bleed="inset"`, `RecordPage.Body`, `ReadingColumn`)  | `UnsafePageInset` (`reason`)                 |
  | `/layout`      | `CollectionLayout`      | `CollectionPage` or `CollectionSection`                                                 | `UnsafeCollectionLayout` (`reason`)          |
  | `/layout`      | `ToolbarAction`         | Typed `action` (`PageAction`) on `WorkspacePage` / `RecordPage.View` / `CollectionPage` | `UnsafeToolbarAction` (`reason`)             |
  | `.` (root)     | `Panel`                 | Flat `MetricGrid`, `WorkspacePage`, `CollectionPage`, or `RecordPage`                   | `UnsafePanel` (`reason`)                     |
  | `.` (root)     | `SectionHeading`        | `CollectionSection`, `WorkspacePage`, or `Subheading`                                   | `UnsafeSectionHeading` (`reason`)            |
  | `/overlays`    | `Drawer`                | `AppShell` (owns phone nav drawer) or full-page `RecordPage`                            | `UnsafeDrawer`                               |
  | `/navigation`  | `Tabs`                  | `WorkspacePage` `body={{ kind: 'tabs', ... }}` or `ContentTabs`                         | `UnsafeTabs`                                 |
  | `/collections` | `CollectionToolbar`     | `CollectionPage` or `CollectionSection`                                                 | `UnsafeCollectionToolbar` (`reason`)         |
  | `/collections` | `TableQueryFrame`       | `CollectionPage` or `CollectionSection`                                                 | `UnsafeTableQueryFrame` (`reason`)           |
  | `/collections` | `CollectionFilters`     | `CollectionPage` / `CollectionSection` `query.filters`                                  | `UnsafeCollectionFilters`                    |
  | `/collections` | `useCollectionControls` | `CollectionPage` or `CollectionSection`                                                 | `useUnsafeCollectionControls`                |
  | `/collections` | `useLocalTableQuery`    | `CollectionPage` / `CollectionSection` `query={{ mode: 'local', ... }}`                 | `useUnsafeLocalTableQuery`                   |

- **`DataTable` is strictly static.** `DataTable` from `@mechane-ai/elements/collections` now accepts only
  `query={{ mode: 'static', reason }}`. Passing `mode: 'local'`, `'controlled'`, or `'frame'` is a type error — move
  searchable or filterable tables to `CollectionPage` or `CollectionSection` so search and filters attach directly to
  the title header. (Legacy queried tables remain available only as `UnsafeDataTable` from `/unsafe` with `reason`.)
- **`RecordPage.Body` owns its page inset.** Remove outer `PageInset` wrappers inside `RecordPage.Body` to avoid double
  padding. Keep `ReadingColumn` only when prose or forms need a bounded line measure.
- **No manual Refresh actions.** `PageAction` (`'create' | 'navigate' | 'export' | 'action'`) throws at runtime if
  `label` matches `Refresh`, `Reload`, or `Refetch`. Live reads update quietly; expose `Retry` only inside inline
  failure states (`ReadView`, `EmptyState`, or a collection header failure popover).

### Migration snippets

```tsx
// Before: stacked PageLayout + PageSection + PageInset
import { PageInset, PageLayout, PageSection } from '@mechane-ai/elements/layout';

<PageLayout title="Overview">
  <PageSection title="Summary" summary={<MetricGrid metrics={metrics} />}>
    <PageInset>
      <RunsChart {...chartProps} />
    </PageInset>
  </PageSection>
  <PageSection title="Breakdown">
    <DataTable rows={rows} columns={columns} query={{ mode: 'local', search: (r) => r.name }} />
  </PageSection>
</PageLayout>;

// After: WorkspacePage with tabs (>= 2) and CollectionSection (header-fused query)
import { CollectionSection, MetricGrid, tableColumns } from '@mechane-ai/elements/collections';
import { WorkspacePage } from '@mechane-ai/elements/layout';

<WorkspacePage
  title="Overview"
  body={{
    kind: 'tabs',
    label: 'Overview views',
    tabs: [
      {
        id: 'trends',
        label: 'Trends',
        content: {
          kind: 'summary-and-surface',
          summary: <MetricGrid metrics={metrics} />,
          surface: <RunsChart {...chartProps} />,
          bleed: 'inset',
        },
      },
      {
        id: 'breakdown',
        label: 'Breakdown',
        content: {
          kind: 'single',
          bleed: 'full',
          surface: (
            <CollectionSection
              title="Breakdown"
              columns={[tableColumns.primary({ id: 'name', label: 'Name', text: (r) => r.name })]}
              getRowId={(r) => r.id}
              read={{ state: 'ready', rows }}
              empty="No records."
              query={{ mode: 'local', search: (r) => r.name, filters: { reason: 'No facets.' } }}
            />
          ),
        },
      },
    ],
  }}
/>;
```

```tsx
// Before: RecordPage.Layout + manual PageInset
import { PageInset, RecordPage } from '@mechane-ai/elements/layout';
<RecordPage.Layout backLabel="Runs" backHref="/runs">
  <RecordPage.Body>
    <PageInset>
      <RecordPage.Header title={run.name} />
      {body}
    </PageInset>
  </RecordPage.Body>
</RecordPage.Layout>;

// After: flat RecordPage.View (or RecordPage.Body, which now applies inset automatically)
import { RecordPage } from '@mechane-ai/elements/layout';
<RecordPage.View
  backLabel="Runs"
  backHref="/runs"
  title={run.name}
  metrics={<MetricGrid metrics={metrics} />}
  body={{ kind: 'single', content: body }}
/>;
```

```tsx
// Temporary escape hatch during migration (requires a concrete reason)
import { UnsafePageLayout } from '@mechane-ai/elements/unsafe';
<UnsafePageLayout reason="Custom multi-pane canvas pending migration to Workbench" title="Canvas">
  {children}
</UnsafePageLayout>;
```

### Adopt

- **`WorkspacePage` and typed `PageAction`** from `@mechane-ai/elements/layout` — caps each view to `single`,
  `summary-and-surface`, or `tabs` (`>= 2`, route-backed via `href` or local).
- **`RecordPage.View`** from `@mechane-ai/elements/layout` — single-component flat record page with built-in inset,
  optional `metrics`, typed `action`, and `single` or `tabs` (`>= 2`) body.
- **`tableColumns`** from `@mechane-ai/elements/collections` — declarative `primary`, `text`, `status`, `copyId`,
  `number`, `timestamp`, and `link` column factories with built-in single-line truncation and alignment.
- **`ReadState<T>` and `ReadView`** from `@mechane-ai/elements/feedback` — canonical async read wrapper preserving
  loading placeholder geometry, showing inline `EmptyState` with `Retry` on failure, and retaining usable data quietly
  during background refreshes.
- **`pnpm exec mechane-elements-check [dir]`** — static guardrail CLI checking `no-refresh-button`,
  `max-blocks-per-view`, `no-detached-table-query`, `no-panel-card-bloat`, `no-unsafe-without-reason`,
  `no-inline-style`, and unapproved `/unsafe` imports (`--allow-unsafe` during incremental migrations).
- **`@mechane-ai/elements/verify`** — Playwright-compatible `verifyMechanePage(page, options)` and
  `formatVerifyReport(report)` checking `full-bleed-alignment`, `detached-query-controls`, `refresh-button-in-toolbar`,
  `too-many-blocks`, `table-cell-overflow`, and `horizontal-overflow`.

## 0.76.0

No change is required. `PipelineDiagram` and `PipelineDiagramPlaceholder` are added for left-to-right stage topology and
lineage views.

- **`PipelineDiagram` from `@mechane-ai/elements/charts/graph`.** Renders stages in automatic longest-path topological
  columns (with optional explicit `column` overrides and cycle-safe layout), auto-bounded `groups` boxes, smooth cubic
  Bézier edges with directional arrowheads and optional collision-checked midpoint labels, and upstream/downstream
  lineage highlighting on hover, focus, or selection. Linked stages render `RouteLink` cards calling `onNavigate(stage)`
  on unmodified primary clicks while preserving modifier-click new-tab navigation.
- **`PipelineDiagramPlaceholder` from `@mechane-ai/elements/charts/graph` and `@mechane-ai/elements/charts`.** Zero-CLS
  skeleton placeholder reserving the exact `FigureFrame` height (`compact`, `regular`, or `tall`) with neutral stage
  card columns while pipeline topology loads.

## 0.75.0

No change is required. JSON syntax highlighting is fixed, `RecordPage.Header` adds a compact scale, and `JsonViewer`
adds dense trace inspection controls.

- **Pierre JSON syntax highlighting (`CodeBlock` and `DiffViewer`).** Added `property`, `property.json_key`, `boolean`,
  and `constant` mappings to `highlightTheme` so JSON keys, strings, numbers, booleans, and `null` render with distinct
  `syntaxColors` tokens in light and dark themes.
- **`RecordPage.Header` `isCompact`.** Pass `isCompact` to render an operational record title at the compact section
  heading scale (and matching compact skeleton geometry while `isLoading` is true) instead of the 36px hero title.
- **`JsonViewer` trace/payload upgrades.** Added optional `defaultExpandedDepth` (default `1`), `maxHeight`
  (`number | 'none'`, default `400`), `variant` (`'default' | 'embedded'`), and `title` props, compact **Expand all** /
  **Collapse all** header controls for nested payloads, tighter monospace row density (`22px` minimum row height without
  bottom panel padding), and `syntaxColors` highlighting matching `CodeBlock`.

## 0.74.0

### Breaking changes

- **`Drawer` is locked to left-edge navigation only.** Removed `Drawer.Root` `side` and `Drawer.Popup` `size`.
  Right-edge slide-out drawers and pop-out inspectors are not a mechane pattern — navigate collection row clicks to a
  full-page `RecordPage` with a shareable URL instead. `Drawer.Popup` keeps `overflow-x: hidden` and restores its fixed
  right-side hairline border for left-edge navigation sheets.
- **`CollectionPage` `inspector` removed.** `CollectionPage` is a pure full-width list; link each record to a full-page
  `RecordPage` via `rowAction={{ href }}`. For specialized simultaneous-context tools (such as trace scrubbing), compose
  `Workbench` directly.

### Adopt

- **`RecordPage` zero-CLS drill-down and metadata.** `RecordPage.Layout` widens `navigation` to accept
  `PageNavigationPlaceholder` (`{ isPlaceholder: true, items }`) and forwards `scrollRestorationId` to `PageLayout`.
  `RecordPage.Header` adds `meta` (for inline `Status`, `Badge`, `CopyValue` ID, and `Timestamp`), `isLoading`, and
  `hasDescription` so cold record loads hold exact heading and description geometry with zero CLS. Wrap
  `RecordPage.Body` in `ReadingColumn` (or `PageInset`) so text is not flush against the edge.
- **`ChartPlaceholder` from `@mechane-ai/elements/charts`.** Universal zero-CLS `AsyncRegion` placeholder wrapping
  `FigureLoading` with `height?: PlotHeight` (`compact` = 160px, `regular` = 260px, `tall` = 380px), `hasLegend`, and
  `title` (default `"Loading chart"`) so every chart family reserves its exact rendered height while pending.

## 0.73.0

No change is required. Two props are new, and two runtime behaviors are fixed.

- **`Drawer.Popup` `size`** accepts `"sm"` (400px), `"md"` (560px), or `"lg"` (760px), each capped at `100vw`, and clips
  horizontal overflow (`overflow-x: hidden`) so wide tables or code blocks inside right-edge drawers never clip controls
  or push the sheet offscreen. Omit `size` to preserve content-driven widths such as `AppShell`.
- **`CollectionPage` `inspector`** accepts a `Workbench` inspector (`{ label, content }`) and renders the table body
  inside a resizable split pane below the filter toolbar while preserving `window: { height: "fill" }`. Omit `inspector`
  for the existing full-width layout.
- **`EventStrip` sub-minute auto-domains and sub-second durations** now scale automatic domain padding proportionally to
  the event span instead of enforcing a 1-minute minimum pad, and format sub-second interval durations in milliseconds
  instead of `0 seconds`.
- **Chart and collection agent actions** (`Chart` `select` and `QueryControls` `setQuery`, `submitSearch`, `setFilter`)
  are now always exposed as methods that throw descriptive errors when unavailable instead of getters returning
  `undefined` or `null`, eliminating `[ui-sdk]` `agent.actions` dev/test warnings.

## 0.72.0

No change is required. Two props are new.

- **`Drawer.Root` `side`** opens a transient sheet from the `"left"` (default) or `"right"` edge and places the inner
  hairline border on the matching edge of `Drawer.Popup`. Use `RecordPage` for detail views that need a shareable URL
  and `Workbench` for persistent split views; use `Drawer` with `side="right"` for transient edge sheets and inspectors.
- **`AsyncRegion` `isRefreshing`** on `state="ready"` sets `aria-busy` on the rendered content wrapper while a
  background refresh runs, keeping children mounted without replaying reveal animations.

## 0.71.1

Returning to a source in a group focuses it in the timeline's source picker when later history moves it to another row.

## 0.71.0

`StreamTimeline` labels each interval or report on its time lane. To link both ends of an interval, supply its
`startSource` and keep the result in `href`. Give a long source title a shorter `displayLabel` when the lane needs one.
Pass `focusTime` to bring a search result into view and restore the position from `onNavigate` when the reader returns
from a source.

## 0.70.0

Applications can import `StreamTimeline` from `@mechane-ai/elements/charts/timeline` to browse linked streams on one
scrolling time axis. The `research-history` recipe takes stream rows with source links and an explicit time domain.

## 0.69.2

The `research-history` recipe shows one kind of event with a direct route to each source. Existing component APIs
require no changes.

## 0.69.1

An `EventStrip` time window clips marks. Its readout and accessible table retain the recorded endpoints and duration.

## 0.67.0

- Import `CollectionPage` and `CollectionSection` from `@mechane-ai/elements/collections`. Give the collection its read
  state and choose a local query for complete authorized rows or a controlled query for paged records. Its title owns
  the search and filter controls even when the page has navigation.
- Move record detail to a link. For simultaneous inspection, compose a dedicated `Workbench`. Move scope selection into
  the application's route and actions. Replace a collection notice with the specific failure or mutation feedback the
  user needs.

## 0.66.0

No change is required. Two parts are new.

- **`CardColumns` from `/collections`** shows records as cards in named columns, such as tasks by state. It takes
  `columns`, `getCardId`, `getCard` and a `locale`. Pass `onMoveCard` for a move menu on each card, and a card's
  `moveTargets` to limit its destinations. It has no drag and drop. `status` marks a pending or failed read.
- **`MessageReactions` from `/ai`** and a new `Message` `reactions` slot. The row shows reaction chips with counts and
  an add control over the emoji your app supplies as `choices`. It reports every change through `onReactionToggle`.
  Existing `Message` uses are unchanged.

## 0.65.0

- Remove `showNavigation` from page toolbars. In a workspace, the shell supplies navigation alongside a leading back
  action. Standalone pages and the shell's focus mode automatically omit the toggle.
- Provide a table, calendar grid or other full-width surface as `PageSection` children. Move a former `breakdown` value
  into children. Use `summary` for inset metrics. Wrap a form or reading block that relied on the old child inset in
  `PageInset`. Replace an existing `PageContent` wrapper with `PageInset` only where a local inset is intended.
- Remove wide or full-bleed `DetailPage` wrappers. Put sections directly in the layout. Replace centered `DetailPage`
  uses with `ReadingColumn` when the content needs a bounded line length.
- Remove `isFlush` from `WorkbenchScroll`. Its children and `RecordPage.Body` now span their pane. Wrap only the leaf
  form or explanation in `PageInset` when it needs space.
- Supply an inspector to `Workbench` when it is needed. Its desktop split is resizable by default. Remove `isResizable`
  and `inspectorInitialPercent`. Use `PageInset` for inset text inside the inspector.
- Move workspace selectors into `AppShell.sidebarControls`. The shell aligns controls with the navigation rows and
  handles the collapsed sidebar and the phone drawer.

## 0.49.1

Fixes from the first essay ported onto the teaching layers. No import changes. An essay written for 0.48 type checks
unchanged; it prints less and behaves differently in the places below.

### Behavior to check

- **A chart or scene inside an article `Figure` no longer prints its title or description.** The `Figure` caption names
  the figure, and the chart's `title` stays its accessible name. Remove any caption you shortened to avoid the
  repetition, and move words a reader needs from a chart `description` into the caption or the prose.
- **A turned-away face is not rendered.** A `SceneNode` or `SceneCard` draws only the face toward the reader, so a
  face-down card has no rank or suit in its text or its accessible name. A face with rich content remounts after a turn.
  A card's `id` still reaches the page: keep it free of the rank and suit when the card may be face down.
- **`ScenePoint` with `sets` or `onMove` is a slider.** It is its own Tab stop with `role="slider"`, moves on the step
  grid with the arrow keys, takes ten steps with Shift or Page Up and Page Down, and goes to the ends with Home and End.
  It no longer moves while it is the plot's arrow-key cursor.
- **Scenes are narrower before they scroll.** A wire now asks for the room its stroke, text and arrow need, not a fixed
  64 px. Remove a `minWidth` you set to stop a small diagram scrolling on a phone.
- **`SceneSlot` `isActive` only marks the slot.** Other objects no longer recede.
- **A pointer press that acts leaves nothing dimmed.** In a `Scene` with `onSelectedChange`, pressing an object with a
  pointer no longer fades the others. The arrow-key cursor keeps its emphasis.
- **`SceneCells` column labels wrap** above their column and a long word overhangs instead of being cut.
- **The essay's text column keeps its measure** at wide widths. A beat's paragraphs were up to 93 characters wide and
  are 68 again.
- **`Transport` and `ParamSlider` grow** to fill a flex row. A `ParamSlider` wraps below 12rem of room.
- **No scene text is under 12 px.** Small card corners and token captions were 11 px.

### Adopt

- **`Article` `hasContents={false}`** leaves the contents list out at every width, for a host with its own navigation.
  Control the beat through `lessonProps`.
- **Framed figures.** The article `Figure` takes `header` and `footer` strips for a figure's own controls and draws one
  hairline frame around the strips and the visual. `isFramed` frames a figure that has no controls. The strips are inert
  in the static view and the sheet.
- **`resetBeat`.** `useLesson(lesson).resetBeat(beat)` returns one beat's params to their opening values in one change.
  A beat owns the params its states name, or the ones listed in its new `params` field. `reset()` and `show()` still act
  on the whole lesson.
- **Timed and eased playback.** `Playback` `pace` also takes `{ run: 'short' | 'regular' | 'long', isEased? }`: the
  whole range plays in 2, 5 or 10 seconds on the shared clock, with an ease-out when asked.
- **Pressable scene parts.** `Scene` `onSelectedChange` with `selected={null}` makes a press an action, such as turning
  a card over. The new `labels.press` says what a press does in the plot's accessible name.
- **`SceneWire` `bend`** bows a wire off its line by a signed number of pixels, to pass a node that sits between its
  ends.
- **`SceneCells` cell `tone` and `isMuted`** color one cell with a chart tone or gray it out.
- **`CaptionScope` and `useIsCaptioned`** from `/charts` are what the article `Figure` uses. A custom captioned
  container wraps its charts in `CaptionScope` to get the same rule.

## 0.49

A research kit with the form, text and layout parts it needed. Nothing to change.

### Adopt

- **A research kit.** `/kits/research` has `FindingCard`, `MilestonePath`, `SpecimenDiff` and `WorkHeartbeat`, for
  tracking research milestones, paired specimen diffs, work reports and findings.
- **`TokenInput`** from `/forms`, with `fromText`, `toText`, `toLabel` and `defaultCodec`.
- **`TextMatch`** from `/content`, with `matchRanges`, `matchSegments` and `fuzzyScore`.
- **`FigureGrid` and `SidebarBrand`** from `/layout`.
- **Types:** `PanelProps` from the root entry, `MetricChange` from `/collections`, `ScatterDiagonal` from
  `/charts/cartesian` and `LensLayerGroup` from `/kits/interpretability`.

## 0.48

elements has a teaching family: lessons, diagrams with identity, explorable essays and tutor tools. It adds six entries
and removes one. The only breaking change is that the `/kits/explainers` entry is gone. Its exports moved to the new
entries or were removed, with no aliases: change each import.

### Change

- **`/kits/explainers` is removed.** Each export has a new home or is gone, as the table shows. An essay is not a kit
  any more. It is an `Article` on a lesson, from `/article`, `/lesson` and `/scene`.

  | Old import from `/kits/explainers`                            | New import                               | What changed                                                                                                                                                                                                      |
  | ------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `BoundValue`                                                  | `BoundValue` from `/lesson`              | Nothing. Same props and types (`BoundValueProps`, `BoundValueScale`, `BoundValueChangeDetails`). Inside a lesson, `<Param name="…" />` is the bound value of a declared param.                                    |
  | `Explainer`                                                   | `Article` from `/article`                | The `figures` list is gone: figures are numbered in reading order from each `Figure`. `Article` needs `lesson` (from `defineLesson`), `locale` and `title`, and renders the lesson, tone scope and chart link.    |
  | `NumberedFigure`                                              | `Figure` from `/article`                 | `id`, `caption` and `children` are the same. It adds `description`, `reads` and `size`. It must sit inside an `Article`; outside one it shows an error.                                                           |
  | `FigureReference`                                             | `FigureReference` from `/article`        | Same `to` prop. The number comes from the article's `Figure`s.                                                                                                                                                    |
  | `Term`                                                        | `Term` from `/article`                   | Same `inspects` and `children`. It adds an optional `labels` prop with the hint text.                                                                                                                             |
  | `DiagramPart`                                                 | `DiagramPart` from `/article`            | Same `inspects`, `label` and `children`. It adds an optional `labels` prop.                                                                                                                                       |
  | `StorySteps`                                                  | `Scrolly` and `ScrollyStep`, or `Reveal` | Removed with its types `StoryStep`, `StoryStepChangeDetails`, `StoryStepsLabels` and `StoryStepsProps`. `ScrollyStep` sets lesson values (`values` or `state`) as the reader scrolls. It has no `inspected` prop. |
  | types `ExplainerProps`, `NumberedFigureProps`                 | `ArticleProps`, `FigureProps`            | Renamed with their components.                                                                                                                                                                                    |
  | types `TermProps`, `DiagramPartProps`, `FigureReferenceProps` | the same names from `/article`           | Moved. `TermProps` and `DiagramPartProps` add `labels`.                                                                                                                                                           |

  An essay that kept its numbers in React state moves them into `defineLesson`, and its prose reads them through `Param`
  and `Value`.

  ```tsx
  // Before
  import { Explainer, NumberedFigure, Term } from '@mechane-ai/elements/kits/explainers';
  <Explainer figures={['loss']}>
    <NumberedFigure id="loss" caption="Loss by step.">
      <CurveChart {...props} />
    </NumberedFigure>
  </Explainer>;
  // After
  import { Article, Beat, Figure } from '@mechane-ai/elements/article';
  <Article lesson={lesson} locale="en-US" title="Loss by step">
    <Beat id="training">
      <Figure id="loss" caption="Loss by step." description="A falling line.">
        <CurveChart {...props} />
      </Figure>
    </Beat>
  </Article>;
  ```

- **Chart marks carry their record id.** Marks a figure draws now write `data-chart-mark`, and `DotMark`, `BarMark` and
  `SymbolMark` from `/charts/plot` take a `mark` prop. A stylesheet or a script that matched marks by their other
  attributes can match this one. The attribute is added to `BarChart`, `ScatterPlot`, `DotPlot` and `StripPlot` marks
  and to every chart item the `Chart` primitive renders.

### Adopt

- **Six entries.** `/lesson` (`defineLesson`, `Lesson`, `Param`, `Value`, `Playback`, `Transport`, tweens), `/scene`
  (`Scene`, nodes, wires, plane marks, cards, cells, tokens, `SceneFlow`, `MorphScope`), `/article` (`Article`, `Beat`,
  `Figure`, `Scrolly`, `Predict`, `Challenge`, notes, `TeX`), `/mdx` (`Essay`, `essayComponents`), `/lesson/spec`
  (`validateLessonPlan`, `checkLesson`, `explainerGuide`) and `/lesson/agent` (`tutorTools`, `createLearnerTrace`,
  `playTour`).
- **`heatmapColor`** is exported from `/charts/matrix`, so a scene or an application colors a value on a matrix chart's
  scale.
- **Start an essay.** `pnpm exec mechane-elements-catalog --new-essay <directory>` copies an MDX essay starter into a
  new or empty directory.
- **A full example.** `recipes/counting-cards.tsx` (story `Recipes/Counting Cards`) is one essay that uses every layer.
- **Three skills.** `plan-lesson`, `write-explainer` and `review-explainer` ship in the package, and `--install-skills`
  installs them with the others.

## 0.47

elements has a data display system. Every chart is built from one plot kernel and takes the same figure props. This
release breaks the API of every existing chart. There are no aliases: change each call site.

elements no longer depends on `@visx/hierarchy`, `@visx/scale` or `@visx/shape`, and no chart uses them. If your app
imports `@visx/*` itself, add it to your own `package.json`: it no longer arrives through elements. No export moved from
one entry to another in this release. The names that left an entry are listed under "Removed exports".

### Change

- **`locale` is required on every chart.** A number or a date is written from a declared format and the figure's
  `locale`, so a server and a browser render alike. Pass a BCP 47 tag such as `"en-US"`.
- **Formatter functions are gone.** `formatValue`, `formatX`, `formatY`, `formatTick`, `formatTimestamp`,
  `formatChange`, `formatCount`, `formatProbability` and `formatOffset` are replaced by declared formats: `Intl` options
  as a `ValueFormat` or a `TimeFormat` (which names its `timeZone`). A function is still accepted where no option can
  write the text. Ticks use the compact form of the format unless you set `tickFormat`.

  ```tsx
  // Before
  <BarChart formatValue={(value) => `${value.toFixed(1)} ms`} formatTick={(value) => `${value}`} />
  // After
  <BarChart locale="en-US" valueFormat={{ style: 'unit', unit: 'millisecond', maximumFractionDigits: 1 }} />
  ```

- **Selection is `selected` and `onSelectedChange`.** The `selection={{ selectedId, onSelect }}` object is removed, and
  so is the `ChartSelection` type.

  ```tsx
  // Before
  <Histogram selection={{ selectedId, onSelect: (id) => setSelectedId(id) }} />
  // After
  <Histogram selected={selectedId} onSelectedChange={(id) => setSelectedId(id)} />
  ```

- **Heights are named.** `height` takes `'compact'` (160 px), `'regular'` (260 px) or `'tall'` (380 px), not a number.
  `RelationGraph` `width` and `height` stay numbers: they are the extent of your node positions.
- **Limits are objects.** Every `MAX_*` export is removed, as the table under "Removed exports" shows.
- **`description` is a string** on every chart. It was a `ReactNode` on the time-series charts, `BarChart` and
  `FlowDiagram`.
- **Records take an optional `tone`.** An absent tone comes from the enclosing `ToneScope`, then from the record's
  place.
- **Removed exports.** Each name below left the entry shown and has the replacement beside it.

  | Entry               | Removed                                                                                     | Use instead                                                              |
  | ------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
  | `/charts`           | type `ChartSelection`                                                                       | `selected` and `onSelectedChange` props, and type `FigureSelectionProps` |
  | `/charts/cartesian` | types `ScatterRangeSelection` and `TimeRangeSelection`                                      | `range`, `onRangeChange` and `rangeStep` props                           |
  | `/charts/cartesian` | `MAX_SCATTER_POINTS`                                                                        | `scatterLimits.points`                                                   |
  | `/charts/matrix`    | `MAX_MATRIX_CELLS`                                                                          | `matrixLimits.cells`                                                     |
  | `/charts/matrix`    | `MAX_HEATMAP_TOKENS`                                                                        | `tokenHeatmapLimits.tokens`                                              |
  | `/charts/graph`     | `MAX_FLOW_NODES` and `MAX_FLOW_LINKS`                                                       | `flowLimits.nodes` and `flowLimits.links`                                |
  | `/charts/graph`     | `MAX_RELATION_NODES`, `MAX_RELATION_EDGES`, `MAX_RELATION_GROUPS`, `MAX_RELATION_DIMENSION` | `relationGraphLimits.nodes`, `.edges`, `.groups` and `.dimension`        |

  `ChartInputError` and `colorTone` were helpers inside the package and were never exported from an entry, so an app
  could not import them. They are gone. A chart now shows an invalid input with `FigureInvalid`, which `/charts/plot`
  exports for a chart you build yourself, and takes a hue from `ToneScope` or a record's `tone`.

#### Migration by chart

| Chart                                               | Before                                                                                              | After                                                                                                                           |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `LineChart`, `AreaChart`                            | `formatTimestamp`, `formatValue`, `formatTick`, `rangeSelection={{ value, onChange, step }}`        | `timeFormat`, `valueFormat`, `tickFormat`, `range`, `onRangeChange`, `rangeStep`, and `locale`                                  |
| `SmallMultiples`                                    | `formatTimestamp` on the group, `formatValue` and `formatTick` per panel                            | `timeFormat` and `locale` on the group, `valueFormat` and `tickFormat` per panel. Panels take no `locale`.                      |
| `Sparkline`                                         | No change                                                                                           | No change                                                                                                                       |
| `BarChart`                                          | `domain` required, `formatValue`, `formatTick`, `highlightedSeriesId`, `selection`, `height` number | `domain` optional (fitted from zero), `valueFormat`, `tickFormat`, `highlighted`, `selected`, `onSelectedChange`, `height` name |
| `BreakdownBar`, `Treemap`                           | `formatValue`, `selection`                                                                          | `valueFormat`, `selected`, `onSelectedChange`. `Treemap` `height` is a name.                                                    |
| `BridgeChart`                                       | `formatValue`, `formatChange`, `formatTick`, `selection`                                            | `valueFormat`, `changeFormat`, `tickFormat`, `selected`, `onSelectedChange`                                                     |
| `ScatterPlot`                                       | `xDomain`, `xLabel`, `formatX`, `yDomain`, `yLabel`, `formatY`, `rangeSelection`                    | `x` and `y` as `PlotAxis`, `range`, `onRangeChange`, `rangeStep={{ x, y }}`. A point `tone` is optional.                        |
| `Histogram`                                         | `domain`, `valueLabel`, `formatValue`, `maximumCount`, `countLabel`, `formatCount`                  | `value` and `count` as `PlotAxis`. The count domain starts at zero and is fitted when absent.                                   |
| `ECDF`                                              | `domain`, `valueLabel`, `formatValue`, `probabilityLabel`, `formatProbability`                      | `value` and `probability` as `PlotAxis`. The probability domain is `[0, 1]` when absent.                                        |
| `IntervalPlot`, `RankedBars`                        | `domain`, `valueLabel`, `formatValue`                                                               | `value` as `PlotAxis`. `intervalLabel` stays on `IntervalPlot`.                                                                 |
| `Matrix`, `TokenHeatmap`                            | `formatValue`, `selection`, required `description` and `emptyLabel`                                 | `valueFormat`, `selected`, `onSelectedChange`. `description` and `emptyLabel` are optional.                                     |
| `ColorLegend`                                       | `formatValue`                                                                                       | `valueFormat` and `locale`                                                                                                      |
| `RelationGraph`                                     | `selection`, required `description` and `emptyLabel`, node `tone` required                          | `selected`, `onSelectedChange`. `description` and `emptyLabel` optional, node `tone` optional.                                  |
| `FlowDiagram`                                       | `formatValue`, `selection`, `height` number                                                         | `valueFormat`, `selected`, `onSelectedChange`, `height` name                                                                    |
| `Waterfall`                                         | `label`, `selectedId`, `onSelect`, `formatOffset`, `emptyLabel` required                            | `title`, `selected`, `onSelectedChange`, `offsetFormat`, `locale`. `emptyLabel` is optional. Item `tone` is optional.           |
| `TimeSeriesChartPlaceholder`, `BarChartPlaceholder` | Frame props without `locale`                                                                        | Same frame props and `locale`. `BarChartPlaceholder` `height` is a name.                                                        |
| `SmallMultiplesPlaceholder`                         | `charts`, `height` number                                                                           | `charts`, `locale`, `height` name                                                                                               |

The most common calls, before and after:

```tsx
// BarChart
<BarChart domain={[0, 100]} formatValue={format} highlightedSeriesId={hovered} selection={{ selectedId, onSelect }} height={200} />
<BarChart locale="en-US" domain={[0, 100]} valueFormat={{ maximumFractionDigits: 1 }} highlighted={hovered} selected={selectedId} onSelectedChange={onSelect} height="regular" />

// LineChart (SmallMultiples panels take valueFormat and tickFormat, the group takes timeFormat)
<LineChart formatTimestamp={formatTime} formatValue={format} rangeSelection={{ value: range, onChange: setRange, step: 60_000 }} />
<LineChart locale="en-US" timeFormat={{ timeZone: 'UTC', timeStyle: 'short' }} valueFormat={{ maximumFractionDigits: 1 }} range={range} onRangeChange={setRange} rangeStep={60_000} />

// ScatterPlot
<ScatterPlot xDomain={[0, 1]} xLabel="Cost" formatX={usd} yDomain={[0, 1]} yLabel="Quality" formatY={percent} rangeSelection={{ value: range, onChange: setRange, xStep: 0.01, yStep: 0.01, locale: 'en-US' }} />
<ScatterPlot locale="en-US" x={{ label: 'Cost (USD)', domain: [0, 1], format: { style: 'currency', currency: 'USD' } }} y={{ label: 'Quality', domain: [0, 1], format: { style: 'percent' } }} range={range} onRangeChange={setRange} rangeStep={{ x: 0.01, y: 0.01 }} />

// Histogram
<Histogram domain={[0, 500]} valueLabel="Latency (ms)" formatValue={ms} maximumCount={400} countLabel="Requests" formatCount={count} />
<Histogram locale="en-US" value={{ label: 'Latency (ms)', domain: [0, 500], format: { maximumFractionDigits: 0 } }} count={{ label: 'Requests', domain: [0, 400], format: { maximumFractionDigits: 0 } }} />

// ECDF
<ECDF domain={[0, 500]} valueLabel="Latency (ms)" formatValue={ms} probabilityLabel="Share" formatProbability={percent} />
<ECDF locale="en-US" value={{ label: 'Latency (ms)', domain: [0, 500], format: { maximumFractionDigits: 0 } }} probability={{ label: 'Share of requests', format: { style: 'percent' } }} />

// IntervalPlot and RankedBars
<RankedBars domain={[0, 1]} valueLabel="Share of errors" formatValue={percent} />
<RankedBars locale="en-US" value={{ label: 'Share of errors', domain: [0, 1], format: { style: 'percent' } }} />

// Matrix and TokenHeatmap
<Matrix valueLabel="Weight" formatValue={weight} selection={{ selectedId, onSelect }} />
<Matrix locale="en-US" valueLabel="Weight" valueFormat={{ maximumFractionDigits: 2 }} selected={selectedId} onSelectedChange={onSelect} />

// Treemap, BreakdownBar and FlowDiagram
<Treemap formatValue={bytes} selection={{ selectedId, onSelect }} height={180} />
<Treemap locale="en-US" valueFormat={{ notation: 'compact' }} selected={selectedId} onSelectedChange={onSelect} height="compact" />

// BridgeChart
<BridgeChart formatValue={usd} formatChange={signedUsd} formatTick={compactUsd} />
<BridgeChart locale="en-US" valueFormat={{ style: 'currency', currency: 'USD' }} changeFormat={{ style: 'currency', currency: 'USD', signDisplay: 'exceptZero' }} />

// Waterfall
<Waterfall label="Request" selectedId={id} onSelect={setId} formatOffset={ms} />
<Waterfall title="Request" locale="en-US" selected={id} onSelectedChange={setId} offsetFormat={{ style: 'unit', unit: 'millisecond' }} />

// RelationGraph (width and height stay numbers)
<RelationGraph title="Dependencies" selection={{ selectedId, onSelect }} width={640} height={360} />
<RelationGraph locale="en-US" title="Dependencies" selected={selectedId} onSelectedChange={onSelect} width={640} height={360} />

// Sparkline: no change
<Sparkline title="Latency" summary="Steady" unit="ms" timestampUnit="seconds" series={series} valueDomain={[0, 300]} />
```

- **`BridgeChart` `changeFormat`** defaults to `valueFormat` with `signDisplay: 'exceptZero'` when `valueFormat` is
  options. When it is a function, the plus and minus prefix logic is unchanged.
- **A `timeFormat` function receives milliseconds**, whichever `timestampUnit` you declare. `timestampUnit` still tells
  the chart whether your timestamps are seconds or milliseconds.

### Behavior to check

- **Default heights changed.** Time-series charts, `BarChart` and `Treemap` default to `compact` (160 px), where they
  were 180, 200 and 180 px. `BridgeChart` defaults to `regular` (260 px), where it was 240 px. Pass `height="regular"`
  to keep a taller plot.
- **States are shared.** Loading shows `FigureLoading` at the chart's height. The time-series charts, `SmallMultiples`
  and `BarChart` keep their placeholders. Empty and invalid input use `FigureEmpty` and `FigureInvalid`.
- **A partial figure says so.** A chart given `coverage` states how much it draws beside its title, and the footnote
  names `source` and `transforms`.
- **Invalid input is refused with a reason.** Axis domains that exclude data, a log axis with zero, and unordered
  records show an invalid figure. Nothing is clamped or reordered.
- **Tick text and legends changed.** Tick text gains precision until neighbours differ, an axis longer than 120 px shows
  at least three ticks, and an axis that draws its title leaves a `style: 'unit'` out of its ticks. A legend that names
  things sits above the plot, and a color or size scale below it.
- **`IntervalPlot` and `RankedBars` write no value beside each row.** The readout and the exact-value table carry the
  exact values. Both take `height` for the room per row.
- **A hollow mark means missing.** A bin, cell or mark with no value is drawn hollow and read as "Unavailable".
- **Hues come from a scope.** A record with no `tone` takes its hue from the enclosing `ToneScope`, then from its place
  in the figure. Pin `tone` where color carries identity.

### Adopt

- **More charts.** 50 charts are registered in all. `/charts/trend` (`CurveChart`, `RunsChart`, `SlopeChart`,
  `BumpChart`, `HorizonChart`), `/charts/comparison` (`DotPlot`, `DumbbellPlot`, `BulletBar`), `/charts/relationship`
  (`ContourPlot`, `ScatterMatrix`, `ParallelCoordinates`, `EmbeddingMap`, `DensityMap`), `/charts/text`, `/charts/image`
  and `/charts/cells`. `BoxPlot`, `ViolinPlot`, `StripPlot` and `Ridgeline` join `/charts/distribution`.
  `ConfusionMatrix`, `CorrelationMatrix`, `AttentionMatrix` and `CalendarHeatmap` join `/charts/matrix`.
  `AttributionGraph` and `TreeDiagram` join `/charts/graph`. `Icicle` joins `/charts/hierarchy` and `EventStrip` joins
  `/charts/timeline`.
- **Newer props.** `valueLabel` titles the value axis of `LineChart`, `AreaChart`, `SmallMultiples` panels, `BarChart`
  and `BridgeChart`. `Sparkline` takes `layout`, matrices take `cellValues`, and `Waterfall` takes `description`,
  `actions`, `source` and `transforms`.
- **Linked figures.** `ToneScope` gives each id one hue in every figure. `ChartLink` and `ChartGrid` share one
  inspection between figures, so hovering a row in one figure marks the same id in the others. `CurveChart` and
  `DotPlot` take `highlighted` and follow the link when it is left out. `useScopedTone` and `useChartLinkControl` let
  prose and diagrams join in. `CurveChart` takes `labels` of `'legend'`, `'inline'` or `'none'`.
- **Statistics as functions.** `/charts/transforms` has bins, densities, fits, quantiles, ranks, smoothing and sampling,
  each with a `describe...` note for the footnote. `bin2d` counts points for `DensityMap`, and its rows count up from
  the lowest `y`.
- **Figure specs.** `/charts/figure` has `FigureSpec`, `validateFigureSpec`, `Figure`, `describeFigure`, `figureCharts`
  and `chartGuide`, so an agent or a server can describe a figure as JSON, check it, draw it and read it back as text.
  `chartGuide` has one entry per registered chart with what it shows and when to use it.
- **The plot kernel.** `/charts/plot` exports the scales, ticks, axes, marks and states that every chart uses, so you
  can build a chart the library lacks.
- **Kits.** `/kits/explainers`, `/kits/training`, `/kits/operations`, `/kits/evaluation` and `/kits/interpretability`
  compose charts into pages.
- **Large point maps.** `EmbeddingMap` draws up to 100,000 points on canvas and 1,000,000 with WebGL.

## 0.46

Every interactive component now runs on a UI SDK primitive. `@base-ui/react`, `@tanstack/react-virtual` and
`@shadcn/react` are no longer dependencies of the package.

### Change

- **`FilePicker` has a new API.** It was a native file input with `onChange`. It now takes
  `onValueChange(files, details)` with `accept`, `multiple`, `maxFiles`, `maxSize` and `minSize`. It lists the chosen
  files and shows why a file was refused.

  ```tsx
  // Before
  <FilePicker onChange={(event) => setFile(event.currentTarget.files?.[0])} />
  // After
  <FilePicker maxSize={32 * 1024 * 1024} onValueChange={(files) => setFile(files[0])} />
  ```

- **`ChartDatumButton` is removed.** Row charts handle their own rows. Pass `selection` to the chart instead.
- **`Accordion.Root` requires `aria-label` or `aria-labelledby`.**
- **`CSPProvider` takes `nonce` and `children` only.**
- **`Waterfall`'s `selectedRef` is `Ref<HTMLDivElement>`** and points at the selected row.
- **Agent names changed.** `navigation-link` is now `link`, and every elements link reports `href` and `current` and
  offers `follow`. `collection-record` is removed; open a row with `open` on `collection-results`. A chart offers
  `inspect`, `select` and `dismiss`. Update any `allow` function that names the old components or actions.

### Behavior to check

- **One Tab stop per composite.** A table's row actions, the control row above a collection, a timeline's events, a
  waterfall's rows and a row chart with `selection` are each one Tab stop with arrow keys inside. Update tests that
  press Tab once per row.
- `CollectionToolbar` and `FilterChips` have `role="toolbar"` where they had `role="group"`.
- A selectable `DataTable` shows a header checkbox for every supplied row, and Shift with a click selects a range.
- `Waterfall` is a `treegrid`.
- The day pickers show one typed field per date unit instead of the browser's date field.
- `ToggleGroup` sizes to its content instead of stretching across a column.
- On bars and bridge columns the ink edge now means selected only. The band and the readout mark the inspected column.
- A bridge chart leaves out a value label that would touch another label. The value stays in the readout.

### Adopt

- **Change details.** These callbacks gained a second `details` argument with the reason, the source and `cancel()`:
  `Input` and `Textarea` `onValueChange`, a collection's `search.onChange` and `search.onSubmit`, a filter's `onChange`,
  `FilterChips` `onRemove`, a chart's `selection.onSelect`, `Waterfall` `onSelect`, a scatter range's `onChange`, and
  `DataTable` `onSortChange` and `onSelectionChange`. One-argument handlers keep working.
- **`SegmentedControl`** for one choice from a short row. Replace a `ToggleGroup` that forced a single value.
- **`rangeSelection`** on `LineChart` and `AreaChart` for a time range the reader draws, moves and resizes.
- **`history`** on `PromptInput` for Arrow Up recall. Command or Control with Enter always submits.
- New agent components: `message`, `viewer` and `chart-range`.

## 0.29

`ReportSection` is removed. Move its metric summary into the explanatory chart's `report.summary` or
`report.seriesValues`. Use `Stack` when the content already belongs to a region.
