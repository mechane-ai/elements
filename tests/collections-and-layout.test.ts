import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import {
  computeColumnMinimumWidth,
  hasOpposingAlignGutter,
  isCompactIntrinsicRole,
  prepareColumns,
  tableWidths,
} from '../packages/collections/src/data-table-geometry.ts';
import type { DataTableColumnLayout } from '../packages/collections/src/data-table-geometry.ts';
import { tableCellAlign } from '../packages/collections/src/table-cell-align.ts';
import type { NonLoadingLabel, NonLoadingNode } from '../packages/foundations/src/labels.ts';
import type { SidebarSwitcherOption, SidebarSwitcherProps } from '../packages/layout/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

// Compile-time verification of NonLoadingLabel / NonLoadingNode and SidebarSwitcherProps contracts.
type AssertNever<T extends never> = T;
type AssertString<T extends string> = T;

export type LabelGuardChecks = readonly [
  AssertNever<NonLoadingLabel<'Loading…'>>,
  AssertNever<NonLoadingLabel<'Loading...'>>,
  AssertNever<NonLoadingLabel<'Checking session'>>,
  AssertNever<NonLoadingLabel<'Fetching runs'>>,
  AssertNever<NonLoadingNode<'Loading…'>>,
  AssertString<NonLoadingLabel<'Evaluation runs'>>,
  AssertString<NonLoadingLabel<string>>,
];

const sampleSwitcherProps: SidebarSwitcherProps<'alpha' | 'beta'> = {
  label: 'Switch division',
  eyebrow: 'Arena',
  title: 'Alpha',
  value: 'alpha',
  options: [
    { value: 'alpha', label: 'Alpha', detail: '12 models' },
    { value: 'beta', label: 'Beta', detail: '8 models' },
  ] satisfies ReadonlyArray<SidebarSwitcherOption<'alpha' | 'beta'>>,
  onSelect: () => undefined,
  footerActions: [{ id: 'manage', label: 'Manage divisions', onSelect: () => undefined }],
};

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
});

await describe('Single-row PageToolbar, WorkspacePage breadcrumb, and SidebarSwitcher invariants', async () => {
  await test('PageToolbar locks height to pageGeometry.toolbarHeight with nowrap and overflow hidden', () => {
    const source = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/page-toolbar.tsx'), 'utf8');

    assert.match(
      source,
      /toolbar:\s*\{[\s\S]*?flexWrap:\s*'nowrap'[\s\S]*?overflow:\s*'hidden'[\s\S]*?height:\s*pageGeometry\.toolbarHeight/,
    );
    assert.match(source, /actions:\s*\{[\s\S]*?flexWrap:\s*'nowrap'[\s\S]*?height:\s*pageGeometry\.toolbarHeight/);
    assert.doesNotMatch(source, /minHeight:\s*pageGeometry\.toolbarHeight/);
  });

  await test('WorkspacePage renders explicit / breadcrumb separators without nesting <nav>', () => {
    const source = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/workspace-page.tsx'), 'utf8');

    assert.doesNotMatch(source, /<Breadcrumb\.Root/);
    assert.match(source, /<Breadcrumb\.List>/);
    assert.match(source, /styles\.breadcrumbSeparator/);
    assert.match(source, /styles\.breadcrumbAncestor/);
  });

  await test('SidebarSwitcher contract and static/interactive rendering exist', () => {
    assert.equal(sampleSwitcherProps.options.length, 2);
    const source = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/sidebar.tsx'), 'utf8');

    assert.match(source, /export function SidebarSwitcher/);
    assert.match(source, /data-mechane-sidebar-switcher="static"/);
    assert.match(source, /<ChevronsUpDown/);
  });

  await test('tableColumns.metric helper uses number role with sortValue support', () => {
    const source = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/columns.tsx'), 'utf8');

    assert.match(source, /metric<Row, CanSort extends boolean = false>/);
    assert.match(source, /role:\s*'number'/);
    assert.match(source, /sortValue/);
  });
});
