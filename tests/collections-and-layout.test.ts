import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import {
  formatCurrencyValue,
  formatDurationValue,
  formatPercentValue,
  formatRatioValue,
  microUsdToUsd,
} from '../packages/collections/src/column-formatters.ts';
import {
  computeColumnMinimumWidth,
  DEFAULT_METRIC_MIN_WIDTH,
  hasOpposingAlignGutter,
  isCompactIntrinsicRole,
  prepareColumns,
  tableWidths,
} from '../packages/collections/src/data-table-geometry.ts';
import type { DataTableColumnLayout } from '../packages/collections/src/data-table-geometry.ts';
import { normalizeFilterOptions } from '../packages/collections/src/filter-options.ts';
import type { DetailsProps } from '../packages/collections/src/index.ts';
import { tableCellAlign } from '../packages/collections/src/table-cell-align.ts';
import type { MutationButtonProps, RouteLinkProps, UseMutationActionOptions } from '../packages/core/src/index.ts';
import { isCurrentPageClick } from '../packages/foundations/src/current-page-click.ts';
import type { NonLoadingLabel, NonLoadingNode } from '../packages/foundations/src/labels.ts';
import type { ThemeContextValue } from '../packages/foundations/src/theme.tsx';
import type {
  AppShellProps,
  NavigationLinkProps,
  PageAction,
  SidebarSwitcherOption,
  SidebarSwitcherProps,
} from '../packages/layout/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

// Compile-time verification of NonLoadingLabel / NonLoadingNode and SidebarSwitcherProps contracts.
type AssertNever<T extends never> = T;
type AssertString<T extends string> = T;

export type LabelGuardChecks = readonly [
  AssertNever<NonLoadingLabel<'Loading…'>>,
  AssertNever<NonLoadingLabel<'Loading...'>>,
  AssertNever<NonLoadingLabel<'Checking session'>>,
  AssertNever<NonLoadingLabel<'Fetching runs'>>,
  AssertNever<NonLoadingLabel<'Initializing workspace'>>,
  AssertNever<NonLoadingNode<'Loading…'>>,
  AssertString<NonLoadingLabel<'Evaluation runs'>>,
  AssertString<NonLoadingLabel<string>>,
];

const sampleSwitcherProps: SidebarSwitcherProps<'alpha' | 'beta'> = {
  label: 'Switch division',
  title: 'Alpha',
  value: 'alpha',
  options: [
    { value: 'alpha', label: 'Alpha', detail: '12 models' },
    { value: 'beta', label: 'Beta', detail: '8 models' },
  ] satisfies ReadonlyArray<SidebarSwitcherOption<'alpha' | 'beta'>>,
  onSelect: () => undefined,
  footerActions: [{ id: 'manage', label: 'Manage divisions', onSelect: () => undefined }],
};

// Compile-time verification of v0.120 host-stamped ergonomics types.
export type HostStampedTypeChecks = readonly [
  MutationButtonProps<'Archive'>,
  UseMutationActionOptions,
  Extract<PageAction<'Archive'>, { readonly kind: 'mutate' }>,
  RouteLinkProps,
  NavigationLinkProps,
  Pick<AppShellProps, 'mainId' | 'hideSkipLink' | 'skipLinkLabel'>,
  DetailsProps,
  ThemeContextValue | null,
];

await describe('DataTable geometry, alignment, and opposing-alignment gutter', async () => {
  await test('aligns number, timestamp, and actions to trailing end edge', () => {
    assert.equal(tableCellAlign('primary'), 'start');
    assert.equal(tableCellAlign('text'), 'start');
    assert.equal(tableCellAlign('status'), 'start');
    assert.equal(tableCellAlign('number'), 'end');
    assert.equal(tableCellAlign('timestamp'), 'end');
    assert.equal(tableCellAlign('actions'), 'end');
  });

  await test('computes header-aware minimum widths without truncating long sortable headers', () => {
    const rankWidth = computeColumnMinimumWidth({ label: '#', role: 'number', canSort: false });
    const blendedScoreWidth = computeColumnMinimumWidth({ label: 'Blended Score', role: 'number', canSort: true });
    const peakInstructionWidth = computeColumnMinimumWidth({
      label: 'Peak Instruction',
      role: 'number',
      canSort: true,
    });

    assert.equal(rankWidth, 56);
    assert.ok(blendedScoreWidth >= 158, `Expected Blended Score width >= 158, got ${blendedScoreWidth}`);
    assert.ok(peakInstructionWidth >= 180, `Expected Peak Instruction width >= 180, got ${peakInstructionWidth}`);
  });

  await test('leaves non-virtualized table columns flexible for intrinsic auto table layout', () => {
    const columns: ReadonlyArray<DataTableColumnLayout & { readonly canSort?: boolean }> = [
      { id: 'rank', label: '#', role: 'number' },
      { id: 'model', label: 'Model', role: 'primary' },
      { id: 'score', label: 'Blended Score', role: 'number', canSort: true },
      { id: 'status', label: 'Status', role: 'status' },
    ];

    const nonVirtualized = prepareColumns(columns, false);
    const virtualized = prepareColumns(columns, true);

    assert.equal(nonVirtualized[0]?.width, undefined);
    assert.equal(nonVirtualized[2]?.width, undefined);
    assert.equal(virtualized[0]?.width, 56);
    assert.ok((virtualized[2]?.width ?? 0) >= 158);
    assert.equal(isCompactIntrinsicRole('number'), true);
    assert.equal(isCompactIntrinsicRole('status'), true);
    assert.equal(isCompactIntrinsicRole('timestamp'), true);
    assert.equal(isCompactIntrinsicRole('actions'), true);
    assert.equal(isCompactIntrinsicRole('primary'), false);

    const widths = tableWidths(columns, 0);

    assert.ok(widths.minimumWidth > 500);
    assert.equal(widths.compactWidth, widths.minimumWidth);
  });

  await test('applies opposing-alignment gutter whenever a start-aligned column follows an end-aligned column', () => {
    const columns: ReadonlyArray<DataTableColumnLayout> = [
      { id: 'rank', label: '#', role: 'number' },
      { id: 'model', label: 'Model', role: 'primary' },
      { id: 'score', label: 'Score', role: 'number' },
      { id: 'notes', label: 'Suite', role: 'text', isSecondary: true },
      { id: 'status', label: 'Status', role: 'status' },
    ];

    // Index 0 (#): no preceding column
    assert.equal(hasOpposingAlignGutter(columns, 0, false), false);
    // Index 1 (primary) after index 0 (number -> end): gutter required!
    assert.equal(hasOpposingAlignGutter(columns, 1, false), true);
    // Index 2 (number -> end) after primary: no gutter
    assert.equal(hasOpposingAlignGutter(columns, 2, false), false);
    // Index 3 (text -> start) after index 2 (number -> end): gutter required!
    assert.equal(hasOpposingAlignGutter(columns, 3, false), true);
    // Index 4 (status -> start) after index 3 (text -> start): no gutter in desktop mode
    assert.equal(hasOpposingAlignGutter(columns, 4, false), false);
    // In compact mode, index 3 (isSecondary) is hidden, so index 4 follows index 2 (number -> end): gutter required!
    assert.equal(hasOpposingAlignGutter(columns, 4, true), true);
  });

  await test('adds +16px opposing gutter to computeColumnMinimumWidth, prepareColumns, and tableWidths', () => {
    const baseStatusWidth = computeColumnMinimumWidth({ label: 'Pass Rate Outcome', role: 'status', canSort: true });
    const gutterStatusWidth = computeColumnMinimumWidth(
      { label: 'Pass Rate Outcome', role: 'status', canSort: true },
      { hasOpposingGutter: true },
    );

    assert.equal(gutterStatusWidth, baseStatusWidth + 16);

    const columns: ReadonlyArray<DataTableColumnLayout & { readonly canSort?: boolean }> = [
      { id: 'score', label: 'Score', role: 'number' },
      { id: 'suite', label: 'Suite', role: 'text', isSecondary: true },
      { id: 'status', label: 'Pass Rate Outcome', role: 'status', canSort: true },
    ];

    const desktopPrepared = prepareColumns(columns, true, false);
    const compactPrepared = prepareColumns(columns, true, true);

    assert.equal(desktopPrepared[1]?.width, computeColumnMinimumWidth(columns[1]!, { hasOpposingGutter: true }));
    assert.equal(desktopPrepared[2]?.width, baseStatusWidth);
    assert.equal(compactPrepared[2]?.width, baseStatusWidth + 16);

    const widths = tableWidths(columns, 0);

    assert.equal(
      widths.compactWidth,
      computeColumnMinimumWidth(columns[0]!) + computeColumnMinimumWidth(columns[2]!, { hasOpposingGutter: true }),
    );
  });

  await test('gives tableColumns.metric a comfortable minimum width (>= 116px) and optional minWidth hint', () => {
    const defaultWidth = computeColumnMinimumWidth({
      label: 'Win',
      role: 'number',
      minimumWidth: DEFAULT_METRIC_MIN_WIDTH,
    });
    const shortWidth = computeColumnMinimumWidth({
      label: 'CI',
      role: 'number',
      minimumWidth: DEFAULT_METRIC_MIN_WIDTH,
    });
    const customWidth = computeColumnMinimumWidth({ label: 'Pass', role: 'number', minimumWidth: 152 });
    const columnsSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/columns.tsx'), 'utf8');

    assert.ok(defaultWidth >= 116, `Expected default metric width >= 116, got ${defaultWidth}`);
    assert.ok(shortWidth >= 116, `Expected 2-char metric width >= 116, got ${shortWidth}`);
    assert.equal(customWidth, 152);
    assert.match(columnsSource, /readonly minWidth\?:\s*number \| undefined/);
    assert.match(columnsSource, /minimumWidth:\s*spec\.minWidth \?\? DEFAULT_METRIC_MIN_WIDTH/);
  });

  await test('bounds non-virtualized auto table flexible cells with maxWidth: 0 so long primary strings truncate', () => {
    const stylesSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/data-table-styles.ts'), 'utf8');
    const rowsSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/data-table-rows.tsx'), 'utf8');

    assert.match(stylesSource, /flexibleCell:\s*\{\s*width:\s*'auto',\s*maxWidth:\s*0\s*\}/);
    assert.match(stylesSource, /flexiblePrimaryHeader:\s*\{\s*minWidth:\s*\d+\s*\}/);
    assert.match(rowsSource, /styles\.flexibleCell/);
    assert.match(rowsSource, /styles\.flexiblePrimaryHeader/);
  });
});

await describe('Single-row PageToolbar, WorkspacePage breadcrumb, and SidebarSwitcher invariants', async () => {
  await test('PageToolbar locks height to pageGeometry.toolbarHeight, shrinks actions, and compacts padding', () => {
    const source = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/page-toolbar.tsx'), 'utf8');
    const controlsSource = readFileSync(
      resolve(REPO_ROOT, 'packages/collections/src/use-collection-controls.tsx'),
      'utf8',
    );

    assert.match(
      source,
      /toolbar:\s*\{[\s\S]*?flexWrap:\s*'nowrap'[\s\S]*?overflow:\s*'hidden'[\s\S]*?height:\s*pageGeometry\.toolbarHeight/,
    );
    assert.match(
      source,
      /actions:\s*\{[\s\S]*?flexWrap:\s*'nowrap'[\s\S]*?height:\s*pageGeometry\.toolbarHeight[\s\S]*?flexShrink:\s*1/,
    );
    assert.match(source, /\[frameConditions\.toolbarCompact\]/);
    assert.doesNotMatch(source, /minHeight:\s*pageGeometry\.toolbarHeight/);
    assert.match(controlsSource, /search !== undefined && !isOpen/);
    assert.match(controlsSource, /flex:\s*'0 1 clamp\(110px, 34cqi, 240px\)'/);
    assert.match(controlsSource, /minWidth:\s*96/);
  });

  await test('WorkspacePage renders explicit / breadcrumb separators without nesting <nav>', () => {
    const source = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/page-host.tsx'), 'utf8');

    assert.doesNotMatch(source, /<Breadcrumb\.Root/);
    assert.match(source, /styles\.breadcrumbSeparator/);
    assert.match(source, /styles\.breadcrumbLink/);
    assert.match(source, /styles\.breadcrumbCurrent/);
  });

  await test('SidebarSwitcher fits 2-line eyebrow+title and renders collapsed monogram + tooltip', () => {
    assert.equal(sampleSwitcherProps.options.length, 2);
    const source = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/sidebar.tsx'), 'utf8');

    assert.match(source, /export function SidebarSwitcher/);
    assert.match(source, /data-mechane-sidebar-switcher="static"/);
    assert.match(source, /<ChevronsUpDown/);
    assert.match(source, /switcherTwoLine:/);
    assert.match(source, /'?maxHeight'?:\s*\{\s*default:\s*40/);
    assert.match(source, /data-mechane-sidebar-monogram=""/);
    assert.match(source, /title\.trim\(\)\.slice\(0,\s*1\)\.toUpperCase\(\)/);
    assert.match(source, /<Tooltip\.Popup side="right">\{title\}<\/Tooltip\.Popup>/);
  });

  await test('tableColumns.metric helper uses number role with sortValue support', () => {
    const source = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/columns.tsx'), 'utf8');

    assert.match(source, /metric<Row, CanSort extends boolean = false>/);
    assert.match(source, /role:\s*'number'/);
    assert.match(source, /sortValue/);
  });
});

await describe('v0.120 host-stamped ergonomics', async () => {
  await test('quantitative column formatters handle percent, ratio, duration, currency, and unit-scale guards', () => {
    // Percent: default scale '0-1'
    assert.equal(formatPercentValue(0.425), '42.5%');
    assert.equal(formatPercentValue(0.425, { decimals: 0 }), '43%');
    assert.equal(formatPercentValue(1), '100.0%');
    assert.equal(formatPercentValue(0), '0.0%');
    assert.equal(formatPercentValue(-0), '0.0%');
    assert.equal(formatPercentValue(null), '—');
    assert.equal(formatPercentValue(undefined), '—');
    assert.equal(formatPercentValue(Number.NaN), '—');

    // Unit-scale guard throws RangeError outside production when |value| > 1
    assert.throws(() => formatPercentValue(42.5, { columnId: 'passRate' }), RangeError);
    assert.equal(formatPercentValue(42.5, { scale: '0-100' }), '42.5%');
    assert.equal(formatPercentValue(1.5, { allowOver100: true }), '150.0%');

    // Production logs console.error instead of throwing
    const previousNodeEnv = process.env['NODE_ENV'];
    const previousConsoleError = console.error;
    const logged: string[] = [];

    process.env['NODE_ENV'] = 'production';
    console.error = (...args: unknown[]) => {
      logged.push(args.map(String).join(' '));
    };

    try {
      assert.equal(formatPercentValue(42.5, { columnId: 'passRate' }), '4250.0%');
      assert.equal(logged.length, 1);
      assert.match(logged[0] ?? '', /scale "0-1"/);
    } finally {
      if (previousNodeEnv === undefined) {
        delete process.env['NODE_ENV'];
      } else {
        process.env['NODE_ENV'] = previousNodeEnv;
      }
      console.error = previousConsoleError;
    }

    // Ratio
    assert.equal(formatRatioValue(18, 18), '18 / 18');
    assert.equal(formatRatioValue(1200, 1500), '1,200 / 1,500');
    assert.equal(formatRatioValue(18, null), '—');
    assert.equal(formatRatioValue(null, 18), '—');

    // Duration
    assert.equal(formatDurationValue(0), '0ms');
    assert.equal(formatDurationValue(45), '45ms');
    assert.equal(formatDurationValue(1200), '1.2s');
    assert.equal(formatDurationValue(59_990), '1m');
    assert.equal(formatDurationValue(192_000), '3m 12s');
    assert.equal(formatDurationValue(180_000), '3m');
    assert.equal(formatDurationValue(8_100_000), '2h 15m');
    assert.equal(formatDurationValue(null), '—');

    // Currency
    assert.equal(formatCurrencyValue(0), '$0.00');
    assert.equal(formatCurrencyValue(12.4), '$12.40');
    assert.equal(formatCurrencyValue(1240), '$1,240.00');
    assert.equal(formatCurrencyValue(microUsdToUsd(12_400_000)), '$12.40');
    assert.equal(formatCurrencyValue(microUsdToUsd(null)), '—');
  });

  await test('normalizeFilterOptions guarantees a reset option matching defaultValue', () => {
    const withoutDefault = normalizeFilterOptions({
      defaultValue: '',
      options: [
        { value: 'running', label: 'Running' },
        { value: 'failed', label: 'Failed' },
      ],
    });

    assert.deepEqual(withoutDefault, [
      { value: '', label: 'All' },
      { value: 'running', label: 'Running' },
      { value: 'failed', label: 'Failed' },
    ]);

    const original = [
      { value: 'all', label: 'All statuses' },
      { value: 'running', label: 'Running' },
    ];
    const withDefault = normalizeFilterOptions({ defaultValue: 'all', options: original });

    assert.equal(withDefault, original);
  });

  await test('isCurrentPageClick guards modified, non-primary, download, and external target clicks', () => {
    const makeAnchor = (attrs: Record<string, string>) =>
      ({
        hasAttribute: (name: string) => Object.hasOwn(attrs, name),
        getAttribute: (name: string) => attrs[name] ?? null,
        ownerDocument: { querySelector: () => null, defaultView: null },
      }) as unknown as HTMLAnchorElement;

    const makeEvent = (overrides: Record<string, unknown>, attrs: Record<string, string> = { href: '/runs' }) =>
      ({
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        currentTarget: makeAnchor(attrs),
        ...overrides,
      }) as unknown as Parameters<typeof isCurrentPageClick>[0];

    assert.equal(isCurrentPageClick(makeEvent({})), true);
    assert.equal(isCurrentPageClick(makeEvent({ metaKey: true })), false);
    assert.equal(isCurrentPageClick(makeEvent({ ctrlKey: true })), false);
    assert.equal(isCurrentPageClick(makeEvent({ shiftKey: true })), false);
    assert.equal(isCurrentPageClick(makeEvent({ altKey: true })), false);
    assert.equal(isCurrentPageClick(makeEvent({ button: 1 })), false);
    assert.equal(isCurrentPageClick(makeEvent({}, { href: '/runs', download: '' })), false);
    assert.equal(isCurrentPageClick(makeEvent({}, { href: '/runs', target: '_blank' })), false);
  });

  await test('wires MutationButton, PageAction mutate, auto filteredEmpty, Clear all, AppShell SkipLink, useOptionalTheme, and Details rawPayload', () => {
    const mutationSource = readFileSync(resolve(REPO_ROOT, 'packages/core/src/mutation.tsx'), 'utf8');
    const pageHostSource = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/page-host.tsx'), 'utf8');
    const appShellSource = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/app-shell.tsx'), 'utf8');
    const routeLinkSource = readFileSync(resolve(REPO_ROOT, 'packages/core/src/route-link.tsx'), 'utf8');
    const sidebarSource = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/sidebar.tsx'), 'utf8');
    const themeSource = readFileSync(resolve(REPO_ROOT, 'packages/foundations/src/theme.tsx'), 'utf8');
    const collectionPageSource = readFileSync(
      resolve(REPO_ROOT, 'packages/collections/src/collection-page.tsx'),
      'utf8',
    );
    const collectionControlsSource = readFileSync(
      resolve(REPO_ROOT, 'packages/collections/src/use-collection-controls.tsx'),
      'utf8',
    );
    const inspectorSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/inspector.tsx'), 'utf8');

    assert.match(mutationSource, /export function useMutationAction/);
    assert.match(mutationSource, /export function MutationButton/);
    assert.match(mutationSource, /pendingRef\.current/);
    assert.match(mutationSource, /<ConfirmDialog/);
    assert.match(mutationSource, /toast\.success/);
    assert.match(mutationSource, /toast\.error/);

    assert.match(pageHostSource, /action\.kind === 'mutate'/);
    assert.match(pageHostSource, /<MutationButton/);

    assert.match(appShellSource, /mainId = 'app-content'/);
    assert.match(appShellSource, /!hideSkipLink && <SkipLink href=\{`#\$\{mainId\}`\}>\{skipLinkLabel\}<\/SkipLink>/);

    assert.match(routeLinkSource, /readonly onNavigate\?:\s*\(\(\) => void\) \| undefined/);
    assert.match(routeLinkSource, /isCurrentPageClick\(event\)/);
    assert.match(sidebarSource, /readonly onNavigate\?:\s*\(\(\) => void\) \| undefined/);

    assert.match(themeSource, /export function useOptionalTheme\(\): ThemeContextValue \| null/);

    assert.match(collectionPageSource, /title=\{filteredEmptyTitle \?\? 'No matching items'\}/);
    assert.match(collectionPageSource, /Clear filters/);
    assert.match(
      collectionControlsSource,
      /activeChips\.length >= 2 \|\| \(activeChips\.length >= 1 && hasActiveSearch\)/,
    );

    assert.match(inspectorSource, /readonly rawPayload\?:\s*JsonValue \| undefined/);
    assert.match(inspectorSource, /rawPayloadLabel = 'View JSON'/);
    assert.match(inspectorSource, /<JsonViewer value=\{rawPayload\} label=\{rawPayloadLabel\} allowRawToggle \/>/);
  });
});
