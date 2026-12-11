import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement, isValidElement, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StatusMatrix } from '../packages/charts/src/matrix/status-matrix.tsx';
import type { StatusMatrixSelectDetails } from '../packages/charts/src/matrix/status-matrix.tsx';
import { figureValidationMetadata, validateFigureSpec } from '../packages/charts/src/spec/validate-figure.ts';
import { resolveDetailItem } from '../packages/collections/src/detail-item-registry.ts';
import { Details } from '../packages/collections/src/inspector.tsx';
import { isInternalTableColumn, resolveTableColumn } from '../packages/collections/src/table-column-registry.ts';
import * as extendSdk from '../packages/extend/src/index.ts';
import {
  defineDetailItem,
  defineSurface,
  defineTableColumn,
  ExtensionChartFrame,
  extensionStyles,
  useChartHeaderOwner,
} from '../packages/extend/src/index.ts';
import type {
  DocumentSurfaceKind,
  ExtensionSurfaceDefinition,
  ExtensionSurfaceProps,
  ExtensionTableColumnSpec,
} from '../packages/extend/src/index.ts';
import { isSurface, resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';
import type { SurfaceBleed, SurfaceHostContext } from '../packages/foundations/src/surface-descriptor.ts';
import { ChartHeaderOwnerContext } from '../packages/foundations/src/tab-sole-surface-context.tsx';

const REPO_ROOT = resolve(import.meta.dirname, '..');

// Compile-time type contract checks enforced by `tsc --noEmit`.
const forbiddenBleedSurface: ExtensionSurfaceDefinition<'chart', { readonly count: number }> = {
  kind: 'chart',
  // @ts-expect-error defineSurface forbids explicit bleed overrides
  bleed: 'full',
  render: () => null,
  placeholder: () => null,
};

// @ts-expect-error canSort: true requires sortValue
const forbiddenSortableWithoutSortValue: ExtensionTableColumnSpec<{ readonly id: string }> = {
  id: 'score',
  label: 'Score',
  role: 'number',
  canSort: true,
  cell: (row) => row.id,
};

export type ExtendSdkTypeContracts = readonly [
  typeof forbiddenBleedSurface,
  typeof forbiddenSortableWithoutSortValue,
  StatusMatrixSelectDetails,
];

await describe('@mechane-ai/elements/extend SDK', async () => {
  await test('defineSurface derives bleed from kind, registers in WeakMap, and mounts real React elements supporting hooks', () => {
    const expectedBleedByKind: ReadonlyArray<readonly [DocumentSurfaceKind, SurfaceBleed]> = [
      ['collection', 'full'],
      ['calendar', 'full'],
      ['viewport', 'full'],
      ['chart', 'inset'],
      ['detail', 'inset'],
      ['metrics', 'inset'],
      ['progress', 'inset'],
      ['form', 'reading'],
      ['reading', 'reading'],
    ];

    function StatefulSurface({ data, host }: ExtensionSurfaceProps<{ readonly label: string }>) {
      const [count] = useState(3);

      return createElement('div', { 'data-host': host.surfaceId }, `${data.label}:${String(count)}`);
    }

    function SurfacePlaceholder({ host }: { readonly host: SurfaceHostContext }) {
      return createElement('div', { 'data-placeholder': host.surfaceId }, 'loading');
    }

    const host: SurfaceHostContext = { surfaceId: 'surface-1', owner: 'page', isTabSoleSurface: false };

    for (const [kind, expectedBleed] of expectedBleedByKind) {
      const surface = defineSurface({
        kind,
        title: `Custom ${kind}`,
        render: StatefulSurface,
        placeholder: SurfacePlaceholder,
      });

      assert.equal(isSurface(surface), true);
      assert.equal(isSurface({ ...surface }), false);
      assert.throws(() => resolveSurfaceRecord({ ...surface } as never));

      const record = resolveSurfaceRecord(surface);

      assert.equal(record.kind, kind);
      assert.equal(record.bleed, expectedBleed);
      assert.equal(record.title, `Custom ${kind}`);

      const element = record.render({ label: kind }, host);
      const placeholderElement = record.renderPlaceholder(host);

      // Must return real React elements (not invoke the component directly) so React hooks run safely in PageHost.
      assert.ok(isValidElement(element));
      assert.equal(element.type, StatefulSurface);
      assert.ok(isValidElement(placeholderElement));
      assert.equal(placeholderElement.type, SurfacePlaceholder);

      const rendered = renderToStaticMarkup(element);

      assert.ok(rendered.includes(`${kind}:3`));
    }

    assert.throws(
      () =>
        defineSurface({
          kind: 'chart',
          bleed: 'full',
          render: StatefulSurface,
          placeholder: SurfacePlaceholder,
        } as unknown as ExtensionSurfaceDefinition<'chart', { readonly label: string }>),
      /bleed/i,
    );
  });

  await test('defineTableColumn validates inputs, requires sortValue for sortable columns, freezes record, and registers in WeakMap', () => {
    type Row = { readonly id: string; readonly latencyMs: number };

    const mutableSpec = {
      id: '  latency  ',
      label: '  Latency  ',
      role: 'number' as const,
      width: 120,
      minimumWidth: 96,
      canSort: true as const,
      sortValue: (row: Row) => row.latencyMs,
      cell: (row: Row) => `${String(row.latencyMs)} ms`,
    };

    const column = defineTableColumn<Row>(mutableSpec);

    // Mutating the caller object after registration must not affect the stored definition.
    mutableSpec.label = 'Tampered';
    mutableSpec.width = 999;

    assert.equal(isInternalTableColumn(column), true);
    assert.equal(isInternalTableColumn({ ...column }), false);
    assert.throws(() => resolveTableColumn({ ...column } as never));

    const resolved = resolveTableColumn(column);

    assert.equal(resolved.id, 'latency');
    assert.equal(resolved.label, 'Latency');
    assert.equal(resolved.width, 120);
    assert.equal(resolved.minimumWidth, 96);
    assert.equal(resolved.canSort, true);
    assert.equal(Object.isFrozen(resolved), true);
    assert.equal(resolved.sortValue?.({ id: 'r1', latencyMs: 42 }), 42);
    assert.equal(resolved.cell({ id: 'r1', latencyMs: 42 }), '42 ms');

    assert.throws(
      () => defineTableColumn<Row>({ id: '   ', label: 'Valid', role: 'text', cell: (r) => r.id }),
      /non-empty `id`/i,
    );
    assert.throws(
      () => defineTableColumn<Row>({ id: 'valid', label: '   ', role: 'text', cell: (r) => r.id }),
      /non-empty `label`/i,
    );
    assert.throws(
      () => defineTableColumn<Row>({ id: 'a', label: 'A', role: 'number', width: 0, cell: (r) => r.id }),
      /finite positive/i,
    );
    assert.throws(
      () => defineTableColumn<Row>({ id: 'a', label: 'A', role: 'number', width: Number.NaN, cell: (r) => r.id }),
      /finite positive/i,
    );
    assert.throws(
      () =>
        defineTableColumn<Row>({
          id: 'a',
          label: 'A',
          role: 'number',
          minimumWidth: Number.POSITIVE_INFINITY,
          cell: (r) => r.id,
        }),
      /finite positive/i,
    );
    assert.throws(
      () =>
        defineTableColumn<Row>({
          id: 'a',
          label: 'A',
          role: 'number',
          canSort: true,
          cell: (r: Row) => r.id,
        } as unknown as ExtensionTableColumnSpec<Row>),
      /sortValue/i,
    );
  });

  await test('defineDetailItem validates label/reading and renders accessible ui-sdk detail fields for rich ReactNode values', () => {
    const item = defineDetailItem({
      label: '  Latency P95  ',
      value: createElement('span', { 'data-custom-chip': 'ok' }, '42 ms'),
      reading: '  42 milliseconds  ',
    });

    const resolved = resolveDetailItem(item);

    assert.equal(resolved.label, 'Latency P95');
    assert.equal(resolved.reading, '42 milliseconds');
    assert.throws(() => resolveDetailItem({ ...item } as never));

    const html = renderToStaticMarkup(createElement(Details, { 'items': [item], 'aria-label': 'Run metrics' }));

    assert.match(html, /data-custom-chip="ok"/);
    assert.match(html, /aria-label="Run metrics · Latency P95"/);

    assert.throws(() => defineDetailItem({ label: '   ', value: 'x', reading: 'x' }), /non-empty `label`/i);
    assert.throws(() => defineDetailItem({ label: 'Latency', value: 'x', reading: '   ' }), /non-empty `reading`/i);
  });

  await test('ExtensionChartFrame resets ChartHeaderOwnerContext for nested children and /extend omits providers and stylex tokens', () => {
    let observedNestedOwner: unknown = null;

    function NestedOwnerProbe() {
      observedNestedOwner = useChartHeaderOwner();

      return createElement(ExtensionChartFrame, {
        title: 'Inner nested chart',
        locale: 'en-US',
        children: createElement('div', null, 'Inner plot'),
      });
    }

    const html = renderToStaticMarkup(
      createElement(
        ChartHeaderOwnerContext.Provider,
        { value: { kind: 'host', surfaceId: 'tab-surface', headingId: 'tab-heading' } },
        createElement(ExtensionChartFrame, {
          title: 'Outer host-owned chart',
          locale: 'en-US',
          children: createElement(NestedOwnerProbe),
        }),
      ),
    );

    // Outer frame respects host ownership while inner nested chart resets to self ownership.
    assert.deepEqual(observedNestedOwner, { kind: 'self' });
    assert.match(html, /data-mechane-chart-header-owner="host"/);
    assert.match(html, /data-mechane-chart-header-owner="self"/);
    assert.ok(html.includes('Inner nested chart'));

    // extensionStyles is frozen and /extend never leaks ChartHeaderOwnerContext or stylex token modules.
    assert.equal(Object.isFrozen(extensionStyles), true);
    assert.ok('focusRing' in extensionStyles);
    assert.ok('insetFocusRing' in extensionStyles);
    assert.ok('srOnly' in extensionStyles);
    assert.equal('ChartHeaderOwnerContext' in extendSdk, false);
    assert.equal('TabSoleSurfaceContext' in extendSdk, false);
    assert.equal('colors' in extendSdk, false);
    assert.equal('conditions' in extendSdk, false);
  });
});

await describe('Hardened validateFigureSpec', async () => {
  const validSpec = {
    chart: 'BarChart',
    props: {
      title: 'Throughput by model',
      locale: 'en-US',
      categories: ['a', 'b'],
      series: [{ id: 's1', label: 'Tokens/s', values: [120, 185] }],
      valueFormat: { maximumFractionDigits: 0 },
      coverage: { shown: 2, total: 2, unit: 'models' },
      transforms: ['Median across 3 runs'],
      status: 'ready',
      report: { meta: 'Last 24h', seriesValues: { s1: '185 tok/s' } },
    },
  };

  await test('accepts valid plain-JSON figure specs and has zero runtime component imports', () => {
    const result = validateFigureSpec(validSpec);

    assert.equal(result.kind, 'ok');
    assert.ok(Object.keys(figureValidationMetadata).length >= 50);

    const source = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/spec/validate-figure.ts'), 'utf8');

    assert.doesNotMatch(source, /^import\s+(?!type\b)/m, 'validate-figure.ts must have zero runtime imports');
  });

  await test('rejects NaN, Infinity, circular references, and non-JSON values', () => {
    const nanSpec = {
      ...validSpec,
      props: { ...validSpec.props, series: [{ id: 's1', label: 'Tokens/s', values: [120, Number.NaN] }] },
    };
    const infSpec = {
      ...validSpec,
      props: { ...validSpec.props, series: [{ id: 's1', label: 'Tokens/s', values: [Number.POSITIVE_INFINITY] }] },
    };

    const circularProps: Record<string, unknown> = { ...validSpec.props };
    circularProps['self'] = circularProps;

    const circularArray: unknown[] = [];
    circularArray.push(circularArray);

    const nonJsonCases: ReadonlyArray<readonly [string, unknown, RegExp]> = [
      ['NaN', nanSpec, /non-finite/i],
      ['Infinity', infSpec, /non-finite/i],
      ['circular object', { chart: 'BarChart', props: circularProps }, /circular/i],
      ['circular array', { chart: 'BarChart', props: { ...validSpec.props, categories: circularArray } }, /circular/i],
      ['Date object', { chart: 'BarChart', props: { ...validSpec.props, extra: new Date() } }, /non-plain/i],
      ['Map object', { chart: 'BarChart', props: { ...validSpec.props, extra: new Map() } }, /non-plain/i],
      ['BigInt', { chart: 'BarChart', props: { ...validSpec.props, extra: 42n } }, /bigint/i],
      ['Symbol', { chart: 'BarChart', props: { ...validSpec.props, extra: Symbol('x') } }, /symbol/i],
      [
        'undefined in array',
        { chart: 'BarChart', props: { ...validSpec.props, categories: ['a', undefined] } },
        /undefined/i,
      ],
      [
        'React element',
        { chart: 'BarChart', props: { ...validSpec.props, extra: createElement('div') } },
        /non-plain/i,
      ],
    ];

    for (const [label, spec, pattern] of nonJsonCases) {
      const result = validateFigureSpec(spec);

      assert.equal(result.kind, 'invalid', `expected invalid for ${label}`);
      assert.match(result.message, pattern, `unexpected message for ${label}: ${result.message}`);
    }
  });

  await test('rejects forbidden read/hideTitle/callback slots and unknown top-level or owned fields', () => {
    const cases: ReadonlyArray<readonly [string, unknown, RegExp]> = [
      ['forbidden read', { chart: 'BarChart', props: { ...validSpec.props, read: { status: 'ready' } } }, /read/i],
      ['forbidden hideTitle', { chart: 'BarChart', props: { ...validSpec.props, hideTitle: true } }, /hideTitle/i],
      ['forbidden actions slot', { chart: 'BarChart', props: { ...validSpec.props, actions: 'btn' } }, /actions/i],
      [
        'forbidden callback prop',
        { chart: 'BarChart', props: { ...validSpec.props, onSelectedChange: () => {} } },
        /callback/i,
      ],
      ['unknown top-level field', { ...validSpec, extraTop: true }, /only accepts `chart` and `props`/i],
      [
        'unknown coverage field',
        { chart: 'BarChart', props: { ...validSpec.props, coverage: { shown: 1, total: 2, unit: 'x', extra: 1 } } },
        /unknown field `extra`/i,
      ],
      [
        'unknown report field',
        { chart: 'BarChart', props: { ...validSpec.props, report: { meta: 'x', extra: 1 } } },
        /unknown field `extra`/i,
      ],
      [
        'forbidden report.actions',
        { chart: 'BarChart', props: { ...validSpec.props, report: { actions: 'x' } } },
        /actions/i,
      ],
    ];

    for (const [label, spec, pattern] of cases) {
      const result = validateFigureSpec(spec);

      assert.equal(result.kind, 'invalid', `expected invalid for ${label}`);
      assert.match(result.message, pattern, `unexpected message for ${label}: ${result.message}`);
    }
  });
});

await describe('StatusMatrix @ui-sdk compatibility', async () => {
  await test('accepts both 1-arg and 2-arg onSelectedChange callbacks and renders single tab stop via @ui-sdk primitive', () => {
    const legacyHandler = (_cellId: string | null): void => {};
    const detailsHandler = (_cellId: string | null, details: StatusMatrixSelectDetails): void => {
      void details.reason;
      void details.source;
    };

    const htmlLegacy = renderToStaticMarkup(
      createElement(StatusMatrix, {
        title: 'Matrix',
        locale: 'en-US',
        sections: [
          {
            id: 's1',
            columns: [
              { id: 'c1', label: 'Col 1' },
              { id: 'c2', label: 'Col 2' },
            ],
            rows: [{ id: 'r1', label: 'Row 1' }],
          },
        ],
        cells: [
          { id: 'cell-1', sectionId: 's1', rowId: 'r1', columnId: 'c1', lifecycle: 'complete' },
          { id: 'cell-2', sectionId: 's1', rowId: 'r1', columnId: 'c2', lifecycle: 'queued' },
        ],
        selected: 'cell-1',
        onSelectedChange: legacyHandler,
      }),
    );

    const htmlDetails = renderToStaticMarkup(
      createElement(StatusMatrix, {
        title: 'Matrix',
        locale: 'en-US',
        sections: [
          {
            id: 's1',
            columns: [
              { id: 'c1', label: 'Col 1' },
              { id: 'c2', label: 'Col 2' },
            ],
            rows: [{ id: 'r1', label: 'Row 1' }],
          },
        ],
        cells: [
          { id: 'cell-1', sectionId: 's1', rowId: 'r1', columnId: 'c1', lifecycle: 'complete' },
          { id: 'cell-2', sectionId: 's1', rowId: 'r1', columnId: 'c2', lifecycle: 'queued' },
        ],
        selected: 'cell-1',
        onSelectedChange: detailsHandler,
      }),
    );

    for (const html of [htmlLegacy, htmlDetails]) {
      assert.equal([...html.matchAll(/tabindex="0"/gi)].length, 1);
      assert.equal([...html.matchAll(/tabindex="-1"/gi)].length, 1);
      assert.match(html, /aria-pressed="true"/);
      assert.match(html, /Row 1 · Col 1 · Complete/);
    }
  });
});
