---
name: review-elements
description: Review a page built with mechane elements before it ships. Use after building or changing UI with
  `@mechane-ai/elements`, or when asked to check keyboard access, loading states, narrow layouts, themes or agent
  access.
---

# Review an elements page

Run the page in a browser and use it. A passing type check says nothing about focus, loading or layout. Report what you
checked, what failed and what you could not check. For an explorable essay built with the teaching layers, also follow
the `review-explainer` skill, which checks whether it teaches.

## 1. Keyboard alone

Put the pointer away and complete the page's main task.

- Tab reaches every control once, in reading order, with a visible focus ring.
- A table's row actions, a control row, a chart, a timeline, tabs and a segmented control are each **one** Tab stop.
  Arrow keys move inside them. Another Tab stop inside one of these means a wrapper is fighting the component.
- Enter or Space activates. Escape closes the top layer only: a readout before its dialog, a menu before its drawer.
- Closing a dialog, menu or popover returns focus to what opened it. After a save, focus lands on the result.
- Text entry keeps its keys. A shortcut does not fire while the reader types.

## 2. Every read state

Pick one primary action and exercise it in a built application. Check both a phone and a desktop.

- Return the first result immediately, then repeat with the response held. Only the slow read should show the
  surface's built-in placeholder and announce loading once. Release it during the fade. Compare the heading, first
  row and primary action positions with the same content and viewport. Check that pending data never reads as empty
  or zero. Repeat a background reconnect with a row under the pointer.
- On Back, hold any required access check. Keep the shell usable and protected records out of the changing region.
  Once access is confirmed, hold the background request. An eligible cached result should already be usable.
  Run `verifyNavigationNoFlash` on this authorized return. Repeat with access denied and check that neither records
  nor open actions return, even if a later retry fails.
- For multi-read pages, verify `useReadAll` retains the last complete group during refreshes (never mixing old and new
  members) and clears immediately when `resourceKey` changes or any read returns `kind: 'forbidden'`. For dependent
  reads, check that `readAfter` waits for its prerequisite. A child denial still wins if the parent refresh fails.
- A refresh keeps the last result, its focus and any draft on screen, with quiet status (`Freshness`) or an inline
  failure banner with `Retry` (`ReadView`) beside it.
- A first read that fails transiently offers Retry. A successful empty result shows an `EmptyState`.
- A failed refresh keeps usable content in place. In `ReadView`, confirm the non-blocking stale-data failure banner
  renders with an inline `Retry`. For a collection, open the header's failure control and reach the recovery action.
  Check that the same failure is reported once.
- Hold a destination read or route module open. Activate its link, then try Back and Forward. On the first rendered
  frame the old heading, rows and record actions have left the changing region, and the shell stays usable. Release
  responses out of order and confirm only the current destination can appear. Repeat for a record selected by URL.
- A pending save disables a second submit. A failed save keeps the draft.

## 3. Width and pointer

Check 360 pixels wide, a tablet width and a wide desktop.

- The page never scrolls sideways. A wide table or plot scrolls inside its own region.
- Check the collection title and its collapsed search and filter controls together at each width. Long titles can wrap
  while controls remain reachable. Explicitly opening a filter may reveal additional content.
- With a coarse pointer, standalone controls give 44px targets and text fields use 16px text.
- Compare the left and right bounds of a section heading, its table and the containing pane. All three span the same
  width, including at phone width. Compare text positions inside cells separately.
- In the expanded sidebar and phone drawer, compare the workspace selector's outer edges with the surrounding navigation
  row backgrounds. Collapse the sidebar and check the selector and its Tab stop disappear.

## 4. Theme and motion

- Switch to the dark theme and open every menu, dialog, popover and tooltip. A portaled panel in the wrong theme means
  the theme is not on the document root.
- Point at, press, select, open and close every control. Each change is complete in the next frame, on the way in and on
  the way out. Only loaders, arriving content, notifications, live values and lessons move.
- Turn on reduced motion. Fades and slides stop, and nothing waits for an animation to finish. A scene lands on its new
  state at once and a `Playback` jumps to its end.

- For recorded motion, seek forward and backward across a measured change. Check its exact tick, including on the
  keyboard. Drag during playback, leave the viewport and enable reduced motion while playing. The paused frame must stay
  readable and the controls must keep their place. Compare the same tick in the poster and the player. In Inspect,
  select an actor by pointer and keyboard, scrub its metric history, reopen the shared view, and verify that all arms
  share the camera.

## 5. Honest content

- Unknown is not zero. A missing value shows as unavailable, and a chart draws a gap.
- Try the longest real name, a large number, an empty optional field and a single row.
- Dates and numbers carry a unit, and come from a formatter with an explicit locale and time zone.
- An icon-only button has an accessible name. A chart's title says what was measured and for which period. Review a
  chart further in section 8.

## 6. What an agent sees

When the app enables the bridge from `/agent`, print `agent.snapshot()` on the page.

- Every component has a label a person would recognize.
- The listed actions match what the visible controls can do right now. A disabled control offers no action.
- No credential, private draft or hidden record appears in a label, an item or a result.
- A step an agent takes produces the same request and the same pending state as a person's press.

## 7. Read the code once

- Imports come from `@mechane-ai/elements` entries. No second component library or direct `@ui-sdk/*` import renders the
  same kind of control.
- Zero consumer `.css` stylesheets, zero inline `style={{ ... }}`, zero ad-hoc layout `className`s, zero style
  overrides or DOM style injection, and zero consumer `data-mechane-*` markers. `@mechane-ai/elements/styles.css` owns
  the global reset and component styling.
- Every route uses one of the 5 closed archetypes (`CollectionPage`, `RecordPage`, `WorkspacePage`, `WorkbenchPage`,
  `FocusPage`) with opaque `Surface<Kind, Data>` descriptors—no legacy slots (`children`, `content`, `items`, `bleed`,
  `metrics`, `hero`, `placeholder`, `description`, `aside`, `banner`, `header`).
- Every table column comes from `tableColumns.*` (branded) and every detail item from `detailItems.*`.
- No custom `onKeyDown`, tooltip or scroll effect duplicates what the component already does.
- Each value has one owner: controlled with its callback, or an uncontrolled default.
- The server authorizes every read and mutation. The UI's disabled state is not the permission check.

## 8. Figures

Run this pass on every page with a chart, a kit component or a figure spec. Look at the figure, then read its footnote
and its readout.

- **After a chart change, look at the wall first.** When you changed a chart in the elements source, open `Charts/Wall`
  in the elements Storybook before the page. It is one page that draws every registered chart from its `chartGuide`
  example through `Figure`, with one story per family and an `All` story. Compare the changed chart's frame, axes,
  ticks, legend, readout, footnote and states with its neighbors, in the light and dark themes and at phone width. A
  chart that looks different from the others there is wrong before any page uses it. The wall is part of the elements
  Storybook, so an app with only the installed package has no wall. There, compare the figure with its `example` in
  `chartGuide`.
- **One hue per thing.** The same model, run or series has the same hue in every figure, table and sentence on the page.
  A `ToneScope` names the ids. A hue that changes between figures means an id differs or a scope is missing.
- **Linked figures answer together.** Inside a `ChartLink`, hover a row or a point and check that the same id is marked
  in each other figure. A figure that stays still has a different id for the same thing.
- **A spec from JSON validates.** For a figure drawn from a spec, `validateFigureSpec` returns `ok`, or the page shows
  its `message`. An invalid spec in the figure itself shows the same reason in place of the chart.
- **Declared formats and units.** Every number comes from a declared format with a `locale`, and every axis title names
  its unit. A time format names its time zone. No formatter function appears in the props.
- **Bars start at zero.** A bar, histogram or area that starts elsewhere misleads. Dots and lines may use a fitted
  range.
- **Log axes are named.** A log or symlog axis says so in its title. A log axis holds no zero or negative value.
- **Missing is hollow.** A missing value is a hollow mark, a gap or "Unavailable", never zero. A zero is drawn as zero.
- **Partial data states its coverage.** A sample or a window shows how much it draws, such as "1,000 of 48,000 points",
  beside the title.
- **Source and transforms in the footnote.** The footnote names where the data came from and each step the app applied:
  smoothing, binning, quantile method, sample.
- **One meaning per channel.** A dashed stroke is modelled, a pale band is uncertainty, gray is context, and size has a
  legend. No second value axis on one plot.
- **Reachable by keyboard.** The plot is one Tab stop. Arrow keys inspect, Enter selects, and Escape closes the readout.
  A range or a pan has a keyboard path.
- **Readout text is present.** The inspected record states its exact values in text, and the exact-value table lists
  every record.
- **Limits are respected.** The page stays inside each chart's `<chart>Limits` and names its window or aggregate. A
  chart that refuses input shows the reason, not a blank.
- **States match.** Loading holds the final geometry, empty says why, and invalid names the problem.
- **Dark theme and phone width.** In the dark theme, marks and labels keep their contrast. At 360 pixels, labels do not
  overlap, the readout stays in view, and the plot does not scroll the page sideways.
- **No statistic in the chart.** The app computed every quantile, density, bin and fit, with a named transform.

## 9. Editorial restraint & layout defaults

- **Automated gates first.** Run `bunx mechane-elements-check src` (or `pnpm exec mechane-elements-check src`; pass `--max-unsafe=<N>` during migration;
  34 `oxc-parser` AST rules covering CSS ownership `no-consumer-stylesheet`, `no-consumer-style-authoring`,
  `no-style-override`, `no-style-injection`, `no-reserved-markers`, closed page grammar `closed-page-body`,
  `no-compound-nav-label`, `no-nested-page-archetypes`, `max-blocks-per-view`, `no-single-icon-rail`, plus
  `no-refresh-button`, `no-visible-loading-copy`, `no-narrating-ui-copy`, `no-header-badge-soup`, `max-table-columns`,
  `max-metric-grid-items`, `concise-ui-labels`, `no-raw-json-tab`, `no-detached-table-query`, `no-panel-card-bloat`,
  `no-prose-in-table-secondary`, `prefer-metric-column`, `no-ephemeral-page-fetch`, `no-duplicate-descriptor-id`,
  `no-async-sync-action`, `no-unsafe-import`, `no-unsafe-without-reason`, `no-inline-style`,
  `no-adhoc-layout-classname`, `no-raw-html-controls`, `no-segmented-control-overcrowded`, `no-dual-controlled-props`,
  `no-ui-sdk-alongside-elements`, and `parse-error`). Assert structural DOM invariants synchronously in Vitest/JSDOM with
  `verifyMechaneDocument` and across routes, rail areas, and tabs with `verifyMechaneRoutes` / `assertMechaneRoutes`
  (covering `unowned-page-content`, `surface-owner-mismatch`, `unexpected-nested-surface`, `chart-header-owner-missing`,
  `invalid-summary-content`, `rail-sidebar-area-mismatch`, `toolbar-action-appearance`, `toolbar-wrapped`,
  `toolbar-badge-soup`, `visible-loading-text`, `raw-snake-case-label`, `table-too-many-columns`,
  `multiple-metric-grids`, `duplicate-tab-heading`, `metric-detail-too-long`, `table-in-inset-bleed`,
  `chart-in-full-bleed`, `tab-bar-not-top-level`, `flush-tab-to-full-bleed-gap`, `cell-alignment-mismatch`,
  `table-secondary-too-long`, `too-many-toolbar-actions`, `segmented-control-overcrowded`, `empty-route-render`,
  `inert-tab`, and `navigation-flash`), plus `verifyMutationLock`, `verifyDraftRetention`, and optional Playwright
  `verifyMechanePage`.
- **Single-row 48px navbar, canonical `PageAction`, zero badge soup & zero manual Refresh buttons.** Verify the top
  navbar stays `48px` with zero `<Badge>`, `<Status>`, or `meta` pills (domain `status` renders in the body identity
  row), zero `appearance: 'link'` / `trailingIcon` / toolbar `variant` / `tone` overrides, and zero `Refresh`, `Reload`,
  or `Refetch` controls. `Freshness` stays silent while `live` and only renders `Retry` when `stale` or `offline`.
- **Closed surfaces, top sticky tabs & unconditional chart chrome.** Verify `SingleBody` uses one `surface`, optional
  0–4 `facts`, and optional `properties` (`detailsSurface`), while `TabbedBody` / `RouteTabsBody` render zero `facts` or
  `properties` above the tab bar. Verify standalone charts render `ChartHeading` unconditionally (`hideTitle` does not
  exist; only sole-surface tabs and article figures suppress headings via `ChartHeaderOwnerContext`). Verify `Matrix`
  renders legible values (`cellValues="auto"`), concise `axisLabel`, and non-conflicting cell/axis actions.
- **Branded tables, nullable `rowAction`, & live run discipline.** Every table uses branded `tableColumns.*` and
  requires `rowAction`. For live runs/jobs, verify pending rows returning `href: null` render as plain non-interactive
  rows (zero hover or link chrome) and become clickable in place once ready, and verify execution state (`Queued`,
  `Running`, `Failed`, `Completed`) stays separate from win/loss outcomes. Keep `secondary` subtext concise (no prose).
- **Inspector rail closed by default & coupled `MechaneApp` navigation.** Verify `WorkbenchPage` / `workbenchSurface`
  opens with its inspector rail **closed** and restores focus on close. Verify `MechaneApp` / `AppShell` couples rail
  areas and sidebar groups (`rail-sidebar-area-mismatch`), clicking rail areas updates sidebar links, `SidebarSwitcher`
  deduplicates the app eyebrow, and `FocusPage` routes (`route.areaId === null`) render without nested `<main>`.
- **Zero floating clutter & read the first screen.** Hovering table rows must not pop tooltips over adjacent rows, and
  hovering charts must use inline readouts that never clip. Remove narrating filler and separate dashboards
  (`WorkspacePage`) from full collection lists (`CollectionPage`). Reject right-edge slide-out drawers over lists.

Not covered by this review: a real screen reader, a physical touch device and right-to-left text. Say so in the report
unless you ran them.
