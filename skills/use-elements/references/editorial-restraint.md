# Editorial restraint & one task per page

## Reference-First Design Gate

Before creating a new screen or section, name the user job in one sentence and pick a concrete reference screen from
Linear, Vercel, Stripe, GitHub Actions, or Tinker. Map the screen directly to one of the 5 closed page archetypes and 10
opaque `Surface<Kind, Data>` factories. Never invent custom card stacks, KPI walls, or bespoke status widgets—and never
write consumer CSS to work around a missing primitive (use the `extend-elements` Reference-First Admission Gate
instead).

## Closed surfaces & 1–2 blocks per view

Lead with the action the reader came to take. Every route uses one of five unified archetypes (`CollectionPage`,
`RecordPage`, `WorkspacePage`, `WorkbenchPage`, `FocusPage`) sharing `title`, `read`, `actions`, `status`, `alert`, and
`body`, with legacy slots (`children`, `content`, `items`, `bleed`, `metrics`, `hero`, `placeholder`, `description`,
`aside`, `banner`, `header`) rejected statically.

- **`SingleBody`**: one primary `surface`, optional `0–4` inline `facts`, and optional `properties` (`detailsSurface`).
- **`TabbedBody` / `RouteTabsBody`**: `>= 2` full-width sticky top tabs (`{ id, label, body }`). Forbids `facts` and
  `properties` above the tab bar.
- **Toolbar restraint:** Keep the `48px` top navbar single-row and completely free of `<Badge>`, `<Status>`, or `meta`
  pills (use plain muted `identityStatus` for one document lifecycle label, or body `status` for record identity). Keep
  reading controls quiet (`emphasis: 'quiet'`, icon-only `presentation: 'icon'` for `⋯`/`◫`) and reserve
  `emphasis: 'primary'` strictly for active commits (`Done` / `Save` / `Create`), never for toggling an inspector rail.
  Host active-tab controls in `SingleBody.tools` (see `references/workspace.md#double-bar-document-workbenches-01410`).

Separate dashboards (`WorkspacePage` with `metricsSurface` / `chartSurface`) from full collection lists
(`CollectionPage` with `collectionSurface`) so each route owns one job. Full-page `RecordPage` drill-down is mandatory
and `rowAction` is required on every table: link entity rows via
`rowAction: { kind: 'navigation', href: (row) => string | null }` so ready rows open their shareable URL while pending
rows without a destination stay plain and non-interactive (zero hover or link chrome). Opt out only for static reference
tables (`{ kind: 'static', reason }`). Keep `tableColumns.*` `secondary` subtext short and scannable—never prose
sentences. Right-edge slide-out inspector drawers over collections are forbidden; reserve `WorkbenchPage` /
`workbenchSurface` (whose inspector rail defaults to **closed**) strictly for genuine simultaneous-context workflows.

## Live run & job progress (Linear / Vercel / GitHub Actions pattern)

`StagePipeline` was removed in `0.131.0`. Present live runs, evaluations, and jobs calmly without bespoke progress
widgets:

- Put the run's execution state (`Queued`, `Running`, `Failed`, `Completed`) in `RecordPage` `status`.
- Put concise progress counters (`Completed`, `Elapsed`) in `body.facts` (0–4 inline facts).
- List individual jobs or matches in `collectionSurface` using `tableColumns.progress`, `tableColumns.duration`, and
  nullable `rowAction: { kind: 'navigation', href: (job) => (job.isReady ? \`/jobs/\${job.id}\` : null) }`.
- Attach `properties: detailsSurface({ fields, rawPayload })` for metadata and collapsed raw JSON.
- **Keep execution state strictly separate from win/loss or score outcomes.** A finished job that lost or scored low is
  `Completed` in execution state and carries its outcome in a dedicated score/result column.

## Intrinsic geometry, zero consumer CSS & zero card bloat

Let `@mechane-ai/elements/styles.css` (with built-in `@layer reset`), the 5 page archetypes, and the 10 closed surface
factories own all spacing, bleed (`full`, `inset`, `reading`), borders, and loading skeletons. Delete all consumer
`.css` files, inline `style`, ad-hoc layout `className`s, and `UnsafePanel` card wrappers. Use `LinkCard` for flat
destination links and `ActionCallout` (or page `alert`) for inline attention strips.

Give each sentence a job. Remove copy that narrates ordinary controls (`"Click any row…"`), repeats the heading, or
exposes internal `snake_case` field names. Standalone charts render `ChartHeading` unconditionally (`hideTitle` is
removed; only sole-surface tabs and article figures suppress duplicate headings via `ChartHeaderOwnerContext`).

## No manual Refresh buttons & honest multi-read composition

Never place a manual `Refresh`, `Reload`, or `Refetch` button or toolbar action (`NonRefreshLabel`). Live reads update
quietly while keeping authorized content mounted; `Freshness` stays silent while `live` and exposes `Retry` only when
`stale` or `offline`.

Never print visible `"Loading…"`, `"Checking…"`, or `"Fetching…"` text (`NonLoadingLabel`), `"None"`, `0`, or
`EmptyState` while async data is pending, and never flash skeletons on back-navigation. Back reads with `@tanstack/db`
or `@tanstack/query-core`, combine multi-read pages atomically with `useReadAll` (retains the last complete group during
refreshes and clears immediately on `resourceKey` change or `kind: 'forbidden'`), and chain dependent reads with
`readAfter`. Rely on each surface's built-in geometry-matched skeleton instead of writing manual `placeholder` JSX.

## Scope controls

Never render unbounded entity lists (worlds, apps, tenants, projects) as `SegmentedControl` pills (`2–4` fixed options
only, never dynamic `.map`). Put global scope pickers in `MechaneApp` `scope` (`SidebarSwitcher` derives its eyebrow
from shell `appName` with deduplication), and filterable entity selectors in `ComboboxControl`, `SelectControl`, or
`CollectionPage` filters.

## Automated checks

Enforce these defaults in CI and local checks:

- Static `oxc-parser` AST check (including CSS lockdown, `closed-page-body`, `no-compound-nav-label`, `/extend` ban in
  application code, plus `--max-unsafe=<N>` migration ratchet): `bunx mechane-elements-check src` (or
  `pnpm exec mechane-elements-check src`)
- Synchronous Vitest/JSDOM DOM check (`unowned-page-content`, `surface-owner-mismatch`, `unexpected-nested-surface`,
  `chart-header-owner-missing`, `invalid-summary-content`, `rail-sidebar-area-mismatch`, `toolbar-action-appearance`,
  `toolbar-badge-soup`, `visible-loading-text`, `raw-snake-case-label`, `table-too-many-columns`, etc.):
  `verifyMechaneDocument(root?, options?)` from `@mechane-ai/elements/verify`
- Route matrix, rail-area click, tab click, and revisit verifier: `verifyMechaneRoutes(options)` /
  `assertMechaneRoutes(options)` from `@mechane-ai/elements/verify`
- Cached route revisit check: `verifyNavigationNoFlash(root?)` / `assertNoNavigationFlash(root?)`
- Optional live browser DOM geometry check: `verifyMechanePage(page, options?)` / `formatVerifyReport(report)`
