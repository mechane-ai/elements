import * as stylex from '@stylexjs/stylex';
import type { MouseEvent, ReactNode } from 'react';
import type { JsonValue } from '../../content/src/json-viewer.tsx';
import { EmptyState } from '../../feedback/src/feedback.tsx';
import { InternalReadView as ReadView } from '../../feedback/src/read-view.tsx';
import type { ReadState } from '../../feedback/src/read-view.tsx';
import type { SyncVoid } from '../../foundations/src/action.ts';
import { isCurrentPageClick } from '../../foundations/src/current-page-click.ts';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type { BoundedPageActions, OneToFour, Value } from '../../foundations/src/page-types.ts';
import { createSurface } from '../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../foundations/src/surface-descriptor.ts';
import { colors, controls, pageGeometry, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { CollectionSection } from './collection-page.tsx';
import type { CollectionEndProps } from './collection-scroll.tsx';
import { resolveTableColumn, withColumnWidth } from './data-table-layout.tsx';
import type { DataTableColumn, DataTableDensity } from './data-table-layout.tsx';
import type { OptionalSelection, RowInteraction, TableRowsProps } from './data-table-rows.tsx';
import { DataTable, DataTablePlaceholder } from './data-table.tsx';
import { DetailsPlaceholder } from './details.tsx';
import { Details } from './inspector.tsx';
import type { DetailItem } from './inspector.tsx';
import { Metric, MetricGrid } from './metrics.tsx';
import type { MetricChange } from './metrics.tsx';
import type { AtomicTableQuery, CollectionQueryFilters } from './query-codec.ts';
import type { CollectionBulkAction } from './selection.ts';
import { atomicTableControls } from './table-query.tsx';
import type { ControlledTableQuery, LocalTableQuery } from './table-query.tsx';
import type { DataTableSortDetails, TableResultStatus } from './table-results.tsx';
import type { DataTableSort } from './table-sort.ts';
import { PendingTabControls } from './use-collection-controls.tsx';

export type CollectionSurfaceSource<ParentData, Row> =
  | { readonly data: Value<ParentData, ReadonlyArray<Row>>; readonly read?: never }
  | { readonly read: Value<ParentData, ReadState<ReadonlyArray<Row>>>; readonly data?: never };

export type CollectionSurfaceQuery<Row, Filters extends CollectionQueryFilters = CollectionQueryFilters> =
  | LocalTableQuery<Row>
  | AtomicTableQuery<Filters>
  | ControlledTableQuery;

export type CollectionSurfaceSpec<
  Row extends object,
  ParentData = unknown,
  Filters extends CollectionQueryFilters = CollectionQueryFilters,
> = CollectionSurfaceSource<ParentData, Row> &
  OptionalSelection<Row> &
  Pick<
    TableRowsProps<Row>,
    | 'getRowId'
    | 'activeRowId'
    | 'focusRowId'
    | 'onRowHighlightChange'
    | 'hideHeaders'
    | 'rowSizing'
    | 'density'
    | 'window'
    | 'pagination'
    | 'onEndReached'
  > & {
    readonly title?: string | undefined;
    readonly caption?: string | undefined;
    readonly columns: ReadonlyArray<DataTableColumn<Row>>;
    readonly rowAction: RowInteraction<Row>;
    readonly query?: CollectionSurfaceQuery<Row, Filters> | undefined;
    readonly sort?: DataTableSort | undefined;
    readonly onSortChange?: ((sort: DataTableSort | undefined, details: DataTableSortDetails) => void) | undefined;
    readonly emptyTitle?: string | undefined;
    readonly emptyMessage?: string | undefined;
    readonly filteredEmptyTitle?: string | undefined;
    readonly loadMore?: Value<ParentData, CollectionEndProps | undefined> | undefined;
    readonly actions?: Value<ParentData, BoundedPageActions | undefined> | undefined;
    readonly selectionActions?: Value<ParentData, BoundedPageActions | undefined> | undefined;
    readonly bulkActions?: ReadonlyArray<CollectionBulkAction> | undefined;
    readonly placeholderRows?: number | undefined;
  };

const DEFAULT_LOCAL_QUERY: LocalTableQuery<never> = {
  mode: 'local',
  search: { reason: 'Read-only collection without search' },
  filters: { reason: 'Read-only collection without filters' },
};

function pendingControls<Row, Filters extends CollectionQueryFilters>(query: CollectionSurfaceQuery<Row, Filters>) {
  const { search, filters } = query.mode === 'atomic' ? atomicTableControls(query) : query;
  let find: 'button' | 'field' | undefined;
  if (search !== undefined && !('reason' in search)) {
    find = typeof search === 'function' || search.value.length === 0 ? 'button' : 'field';
  }

  return <PendingTabControls find={find} hasFilters={Array.isArray(filters) && filters.length > 0} />;
}

/**
 * Creates a full-bleed opaque `Surface<'collection', ParentData>`.
 * Automatically owns table chrome, header placement, and column-matched cold-start skeletons.
 */
export function collectionSurface<
  Row extends object,
  ParentData = unknown,
  Filters extends CollectionQueryFilters = CollectionQueryFilters,
>(spec: CollectionSurfaceSpec<Row, ParentData, Filters>): Surface<'collection', ParentData> {
  const caption = spec.caption ?? spec.title ?? 'Items';
  const defaultEmpty = <EmptyState title={spec.emptyTitle ?? 'No items yet'}>{spec.emptyMessage}</EmptyState>;

  return createSurface({
    kind: 'collection',
    bleed: 'full',
    title: spec.title,
    render: (parentData, host) => {
      const read: ReadState<ReadonlyArray<Row>> =
        spec.read !== undefined
          ? resolveValue(spec.read, parentData)
          : { status: 'ready', data: resolveValue(spec.data, parentData) };
      const query = (spec.query ?? DEFAULT_LOCAL_QUERY) as LocalTableQuery<Row>;
      const resolvedActions = spec.actions !== undefined ? resolveValue(spec.actions, parentData) : undefined;
      const resolvedSelectionActions =
        spec.selectionActions !== undefined ? resolveValue(spec.selectionActions, parentData) : undefined;
      const resolvedLoadMore = spec.loadMore !== undefined ? resolveValue(spec.loadMore, parentData) : undefined;

      const sectionProps: Record<string, unknown> = {
        ...(host.isTabSoleSurface ? {} : spec.title !== undefined ? { title: spec.title } : {}),
        caption,
        columns: spec.columns,
        getRowId: spec.getRowId,
        rowAction: spec.rowAction,
        read,
        query,
        empty: defaultEmpty,
        ...(spec.filteredEmptyTitle !== undefined && { filteredEmptyTitle: spec.filteredEmptyTitle }),
        ...(spec.sort !== undefined && { sort: spec.sort }),
        ...(spec.onSortChange !== undefined && { onSortChange: spec.onSortChange }),
        ...(spec.selectedIds !== undefined && {
          selectedIds: spec.selectedIds,
          onSelectionChange: spec.onSelectionChange,
          selectionLabel: spec.selectionLabel,
          selectionScope: spec.selectionScope,
          onSelectionScopeChange: spec.onSelectionScopeChange,
          totalMatchingCount: spec.totalMatchingCount,
        }),
        ...(spec.activeRowId !== undefined && { activeRowId: spec.activeRowId }),
        ...(spec.focusRowId !== undefined && { focusRowId: spec.focusRowId }),
        ...(spec.onRowHighlightChange !== undefined && { onRowHighlightChange: spec.onRowHighlightChange }),
        ...(spec.hideHeaders !== undefined && { hideHeaders: spec.hideHeaders }),
        ...(spec.rowSizing !== undefined && { rowSizing: spec.rowSizing }),
        ...(spec.density !== undefined && { density: spec.density }),
        ...(spec.window !== undefined && { window: spec.window }),
        ...(spec.pagination !== undefined && { pagination: spec.pagination }),
        ...(spec.onEndReached !== undefined && { onEndReached: spec.onEndReached }),
        ...(resolvedLoadMore !== undefined && { loadMore: resolvedLoadMore }),
        ...(resolvedActions !== undefined && { actions: resolvedActions }),
        ...(resolvedSelectionActions !== undefined && { selectionActions: resolvedSelectionActions }),
        ...(spec.bulkActions !== undefined && { bulkActions: spec.bulkActions }),
        ...(spec.placeholderRows !== undefined && { placeholderRows: spec.placeholderRows }),
        layout: host.owner === 'page' || (host.isTabSoleSurface && host.isInspectorRail !== true) ? 'fill' : 'flow',
      };

      const Section = CollectionSection as unknown as (
        props: Record<string, unknown>,
      ) => ReturnType<typeof CollectionSection>;

      return <Section {...sectionProps} />;
    },
    renderPlaceholder: () => (
      <>
        {spec.query !== undefined && pendingControls(spec.query)}
        <DataTablePlaceholder
          caption={caption}
          columns={spec.columns}
          hasSelectionColumn={spec.selectedIds !== undefined}
          {...(spec.hideHeaders !== undefined && { hideHeaders: spec.hideHeaders })}
          {...(spec.placeholderRows !== undefined && { rows: spec.placeholderRows })}
          {...(spec.rowSizing !== undefined && { rowSizing: spec.rowSizing })}
          {...(spec.density !== undefined && { density: spec.density })}
        />
      </>
    ),
  });
}

const SECTION_PRIMARY_WIDTH = 200;

const sectionStyles = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
    minWidth: 0,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontFamily: typography.fontFamily,
  },
  section: { display: 'flex', flexDirection: 'column', minWidth: 0, paddingBlockStart: spacing.md },
  sectionDivider: { borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: colors.line },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingInline: pageGeometry.inset,
    paddingBlockEnd: spacing.xs,
    minWidth: 0,
  },
  headingGroup: {
    display: 'inline-flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: spacing.sm,
    rowGap: spacing.xxs,
    minWidth: 0,
  },
  title: {
    margin: 0,
    color: colors.ink,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.strongWeight,
  },
  meta: {
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
  action: {
    'color': colors.muted,
    'fontSize': typography.captionSize,
    'lineHeight': typography.captionLineHeight,
    'fontWeight': typography.mediumWeight,
    'textDecoration': 'none',
    'whiteSpace': 'nowrap',
    'outlineStyle': 'none',
    ':hover': { color: colors.ink, textDecoration: 'underline' },
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 2,
      borderRadius: radii.sm,
    },
  },
  emptyWrap: { padding: pageGeometry.inset },
});

declare const TABLE_SECTION_ROW: unique symbol;

export interface TableSectionAction {
  readonly label: string;
  readonly href: string;
  readonly onNavigate?: (() => SyncVoid) | undefined;
}

export type TableSectionSource<Row> =
  | { readonly data: ReadonlyArray<Row>; readonly read?: never }
  | { readonly read: ReadState<ReadonlyArray<Row>>; readonly data?: never };

type TableSectionBase<Row extends object> = {
  readonly id: string;
  readonly title: string;
  readonly meta?: string | undefined;
  readonly action?: TableSectionAction | undefined;
  readonly columns: ReadonlyArray<DataTableColumn<Row>>;
  readonly getRowId: (row: Row) => string;
  readonly rowAction: RowInteraction<Row>;
  readonly hideHeaders?: boolean | undefined;
  readonly density?: DataTableDensity | undefined;
  readonly emptyLabel?: string | undefined;
  readonly resourceKey?: string | undefined;
  readonly errorTitle?: string | undefined;
  readonly retryLabel?: string | undefined;
  readonly placeholderRows?: number | undefined;
};

export type TableSectionSpec<Row extends object = Record<string, unknown>> = TableSectionBase<Row> &
  TableSectionSource<Row>;

/** Heterogeneous erased table section produced by `defineTableSection(...)`. */
export type ErasedTableSection = {
  readonly [TABLE_SECTION_ROW]: unknown;
  readonly id: string;
  readonly title: string;
  readonly meta?: string | undefined;
  readonly action?: TableSectionAction | undefined;
  readonly columns: ReadonlyArray<DataTableColumn<never>>;
  readonly getRowId: (row: never) => string;
  readonly rowAction: RowInteraction<never>;
  readonly hideHeaders?: boolean | undefined;
  readonly density?: DataTableDensity | undefined;
  readonly emptyLabel?: string | undefined;
  readonly resourceKey?: string | undefined;
  readonly errorTitle?: string | undefined;
  readonly retryLabel?: string | undefined;
  readonly placeholderRows?: number | undefined;
} & TableSectionSource<object>;

export type TableSectionEntry<Row extends object = Record<string, unknown>> =
  | TableSectionSpec<Row>
  | ErasedTableSection;

export type TableSectionsSurfaceSpec<ParentData = unknown, Row extends object = Record<string, unknown>> = {
  readonly title?: string | undefined;
  readonly sections: Value<ParentData, ReadonlyArray<TableSectionEntry<Row>>>;
  readonly emptyLabel?: string | undefined;
};

/**
 * Preserves full row type inference for each section while erasing the row generic so heterogeneous sections (such as
 * Head-to-Head rows and Trial rows) compose cleanly in `tableSectionsSurface({ sections })`.
 */
export function defineTableSection<Row extends object>(section: TableSectionSpec<Row>): ErasedTableSection {
  return section as unknown as ErasedTableSection;
}

const DEFAULT_SECTION_PLACEHOLDER_COLUMNS = [
  { id: 'name', label: 'Name', role: 'primary' as const, width: SECTION_PRIMARY_WIDTH },
  { id: 'outcomes', label: 'Outcomes', role: 'status' as const, isFlexibleTrack: true },
  { id: 'summary', label: 'Summary', role: 'number' as const },
];

const STATIC_SECTION_QUERY = {
  mode: 'static',
  reason: 'Sectioned breakdown table owned by tableSectionsSurface.',
} as const;

function alignSectionColumns<Row extends object>(
  columns: ReadonlyArray<DataTableColumn<Row>>,
  sectionCount: number,
): ReadonlyArray<DataTableColumn<Row>> {
  if (sectionCount < 2 || columns.length < 2) {
    return columns;
  }

  const first = columns[0];

  if (first === undefined || resolveTableColumn(first).role !== 'primary') {
    return columns;
  }

  const hasFlexibleTrailingTrack = columns
    .slice(1)
    .some((column) => resolveTableColumn(column).isFlexibleTrack === true);

  if (!hasFlexibleTrailingTrack) {
    return columns;
  }

  const alignedFirst = withColumnWidth(first, SECTION_PRIMARY_WIDTH);

  return alignedFirst === first ? columns : [alignedFirst, ...columns.slice(1)];
}

function handleSectionActionClick(event: MouseEvent<HTMLAnchorElement>, onNavigate?: () => SyncVoid): void {
  if (onNavigate === undefined || !isCurrentPageClick(event)) {
    return;
  }

  event.preventDefault();
  onNavigate();
}

function renderTableSection<Row extends object>(
  rawSection: TableSectionEntry<Row>,
  index: number,
  sectionCount: number,
  surfaceEmptyLabel: string | undefined,
): ReactNode {
  const section = rawSection as unknown as TableSectionSpec<object>;
  const alignedColumns = alignSectionColumns(section.columns, sectionCount);
  const hideHeaders = section.hideHeaders ?? true;
  const density = section.density ?? 'compact';
  const empty = <EmptyState title={section.emptyLabel ?? surfaceEmptyLabel ?? 'No items yet'} />;

  function renderTable(rows: ReadonlyArray<object>, resultStatus: TableResultStatus = 'ready'): ReactNode {
    return (
      <DataTable
        caption={section.title}
        hideCaption
        hideHeaders={hideHeaders}
        density={density}
        query={STATIC_SECTION_QUERY}
        rows={rows}
        columns={alignedColumns}
        getRowId={section.getRowId}
        rowAction={section.rowAction}
        resultStatus={resultStatus}
        empty={empty}
      />
    );
  }

  const sectionRead = section.read;
  const sectionErrorTitle =
    sectionRead !== undefined
      ? (section.errorTitle ??
        (sectionRead.status === 'failed' && (sectionRead.kind ?? 'retryable') !== 'retryable'
          ? undefined
          : `Could not load ${section.title.toLowerCase()}`))
      : undefined;

  const body =
    sectionRead !== undefined ? (
      <ReadView<ReadonlyArray<object>>
        label={`Loading ${section.title}`}
        read={sectionRead}
        {...(section.resourceKey !== undefined && { resourceKey: section.resourceKey })}
        {...(sectionErrorTitle !== undefined && { errorTitle: sectionErrorTitle })}
        {...(section.retryLabel !== undefined && { retryLabel: section.retryLabel })}
        placeholder={
          <DataTablePlaceholder
            caption={section.title}
            columns={alignedColumns}
            hideHeaders={hideHeaders}
            density={density}
            rows={section.placeholderRows ?? 3}
          />
        }
        render={(rows) => renderTable(rows, sectionRead.status)}
      />
    ) : (
      renderTable(section.data ?? [])
    );

  return (
    <section
      key={section.id}
      data-mechane-table-section={section.id}
      {...stylex.props(sectionStyles.section, index > 0 && sectionStyles.sectionDivider)}
    >
      <div data-table-section-header="" {...stylex.props(sectionStyles.header)}>
        <div {...stylex.props(sectionStyles.headingGroup)}>
          <h2 {...stylex.props(sectionStyles.title)}>{section.title}</h2>
          {section.meta !== undefined && section.meta.length > 0 && (
            <span data-table-section-meta="" {...stylex.props(sectionStyles.meta)}>
              {section.meta}
            </span>
          )}
        </div>
        {section.action !== undefined && (
          <a
            href={section.action.href}
            data-table-section-action=""
            onClick={(event) => handleSectionActionClick(event, section.action?.onNavigate)}
            {...stylex.props(sectionStyles.action)}
          >
            {section.action.label}
          </a>
        )}
      </div>
      {body}
    </section>
  );
}

/**
 * Creates a full-bleed opaque `Surface<'collection', ParentData>` rendering one or more titled, divider-separated
 * `<DataTable />` sections (defaulting to compact 38px rows and hidden column headers) with optional independent
 * `ReadState` boundaries per section, aligned primary columns across multi-section track tables, and an automatic
 * cold-start `<DataTablePlaceholder />`.
 */
export function tableSectionsSurface<ParentData = unknown, Row extends object = Record<string, unknown>>(
  spec: TableSectionsSurfaceSpec<ParentData, Row>,
): Surface<'collection', ParentData> {
  const staticSectionCount = Array.isArray(spec.sections) ? spec.sections.length : 0;
  const staticFirstSection = Array.isArray(spec.sections)
    ? (spec.sections[0] as TableSectionSpec<object> | undefined)
    : undefined;

  return createSurface({
    kind: 'collection',
    bleed: 'full',
    ...(spec.title !== undefined && { title: spec.title }),
    render: (parentData) => {
      const sections = resolveValue(spec.sections, parentData);

      if (sections.length === 0) {
        return (
          <div data-mechane-surface="table-sections" {...stylex.props(sectionStyles.root, sectionStyles.emptyWrap)}>
            <EmptyState title={spec.emptyLabel ?? 'No items yet'} />
          </div>
        );
      }

      return (
        <div data-mechane-surface="table-sections" {...stylex.props(sectionStyles.root)}>
          {sections.map((section, index) => renderTableSection(section, index, sections.length, spec.emptyLabel))}
        </div>
      );
    },
    renderPlaceholder: () => (
      <DataTablePlaceholder
        caption={staticFirstSection?.title ?? spec.title ?? 'Items'}
        columns={
          staticFirstSection !== undefined
            ? alignSectionColumns(staticFirstSection.columns, staticSectionCount)
            : DEFAULT_SECTION_PLACEHOLDER_COLUMNS
        }
        hideHeaders={staticFirstSection?.hideHeaders ?? true}
        density={staticFirstSection?.density ?? 'compact'}
        rows={staticFirstSection?.placeholderRows ?? 4}
      />
    ),
  });
}

export type DetailsSurfaceSpec<ParentData = unknown> = {
  readonly fields: Value<ParentData, ReadonlyArray<DetailItem>>;
  /** Optional raw JSON payload rendered behind a collapsed-by-default disclosure. */
  readonly rawPayload?: Value<ParentData, JsonValue | undefined> | undefined;
  readonly rawPayloadLabel?: string | undefined;
  readonly placeholderRows?: number | undefined;
};

/**
 * Creates an inset opaque `Surface<'detail', ParentData>` backed by branded `detailItems.*` and a collapsed-by-default
 * raw payload viewer. Automatically reserves field-matched skeleton geometry while pending.
 */
export function detailsSurface<ParentData = unknown>(
  spec: DetailsSurfaceSpec<ParentData>,
): Surface<'detail', ParentData> {
  const staticCount = Array.isArray(spec.fields) ? spec.fields.length : undefined;

  return createSurface({
    kind: 'detail',
    bleed: 'inset',
    render: (parentData) => {
      const items = resolveValue(spec.fields, parentData);
      const rawPayload = spec.rawPayload !== undefined ? resolveValue(spec.rawPayload, parentData) : undefined;

      return (
        <Details
          items={items}
          {...(rawPayload !== undefined && { rawPayload })}
          {...(spec.rawPayloadLabel !== undefined && { rawPayloadLabel: spec.rawPayloadLabel })}
        />
      );
    },
    renderPlaceholder: () => <DetailsPlaceholder rows={spec.placeholderRows ?? staticCount ?? 4} />,
  });
}

export type SummaryMetricItem<ParentData = unknown> = {
  readonly label: string;
  readonly value: Value<ParentData, string | number>;
  readonly format?: Intl.NumberFormatOptions | undefined;
  readonly locale?: string | undefined;
  readonly change?: Value<ParentData, MetricChange | undefined> | undefined;
  readonly detail?: Value<ParentData, string | undefined> | undefined;
};

export type MetricsSurfaceSpec<ParentData = unknown> = {
  readonly items: Value<ParentData, OneToFour<SummaryMetricItem<ParentData>>>;
};

function formatSummaryValue(
  value: string | number,
  format: Intl.NumberFormatOptions | undefined,
  locale: string | undefined,
): string {
  if (typeof value === 'string') {
    return value;
  }

  return new Intl.NumberFormat(locale ?? 'en-US', format).format(value);
}

/**
 * Creates an inset opaque `Surface<'metrics', ParentData>` strictly capped at 1–4 summary metrics.
 */
export function metricsSurface<ParentData = unknown>(
  spec: MetricsSurfaceSpec<ParentData>,
): Surface<'metrics', ParentData> {
  return createSurface({
    kind: 'metrics',
    bleed: 'inset',
    render: (parentData) => {
      const items = resolveValue(spec.items, parentData);

      return (
        <MetricGrid>
          {items.map((item) => {
            const rawValue = resolveValue(item.value, parentData);
            const change = item.change !== undefined ? resolveValue(item.change, parentData) : undefined;
            const detail = item.detail !== undefined ? resolveValue(item.detail, parentData) : undefined;

            return (
              <Metric
                key={item.label}
                label={item.label}
                value={formatSummaryValue(rawValue, item.format, item.locale)}
                {...(change !== undefined && { change })}
                {...(detail !== undefined && { detail })}
              />
            );
          })}
        </MetricGrid>
      );
    },
    renderPlaceholder: () => <DetailsPlaceholder rows={2} />,
  });
}

export type SurfaceDescriptorOptions = { readonly title?: string | undefined };
