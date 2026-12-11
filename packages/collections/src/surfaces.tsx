import * as stylex from '@stylexjs/stylex';
import type { MouseEvent, ReactNode } from 'react';
import type { JsonValue } from '../../content/src/json-viewer.tsx';
import { EmptyState } from '../../feedback/src/feedback.tsx';
import type { ReadState } from '../../feedback/src/read-view.tsx';
import type { SyncVoid } from '../../foundations/src/action.ts';
import { isCurrentPageClick } from '../../foundations/src/current-page-click.ts';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type { BoundedPageActions, OneToFour, Value } from '../../foundations/src/page-types.ts';
import { createSurface } from '../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../foundations/src/surface-descriptor.ts';
import { colors, controls, pageGeometry, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { CollectionSection } from './collection-page.tsx';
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
import type { ControlledTableQuery, LocalTableQuery } from './table-query.tsx';
import type { DataTableSortDetails } from './table-results.tsx';
import type { DataTableSort } from './table-sort.ts';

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

      const sectionProps: Record<string, unknown> = {
        ...(host.isTabSoleSurface ? {} : spec.title !== undefined ? { title: spec.title } : {}),
        caption,
        columns: spec.columns,
        getRowId: spec.getRowId,
        rowAction: spec.rowAction,
        read,
        query,
        empty: defaultEmpty,
        ...(spec.filteredEmptyTitle !== undefined && { filteredEmpty: <EmptyState title={spec.filteredEmptyTitle} /> }),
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
      <DataTablePlaceholder
        caption={caption}
        columns={spec.columns}
        hasSelectionColumn={spec.selectedIds !== undefined}
        {...(spec.hideHeaders !== undefined && { hideHeaders: spec.hideHeaders })}
        {...(spec.placeholderRows !== undefined && { rows: spec.placeholderRows })}
        {...(spec.rowSizing !== undefined && { rowSizing: spec.rowSizing })}
        {...(spec.density !== undefined && { density: spec.density })}
      />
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

export interface TableSectionSpec<Row extends object = Record<string, unknown>> {
  readonly id: string;
  readonly title: string;
  readonly meta?: string | undefined;
  readonly action?: TableSectionAction | undefined;
  readonly data: ReadonlyArray<Row>;
  readonly columns: ReadonlyArray<DataTableColumn<Row>>;
  readonly getRowId: (row: Row) => string;
  readonly rowAction: RowInteraction<Row>;
  readonly hideHeaders?: boolean | undefined;
  readonly density?: DataTableDensity | undefined;
  readonly emptyLabel?: string | undefined;
}

/** Heterogeneous erased table section produced by `defineTableSection(...)`. */
export type ErasedTableSection = {
  readonly [TABLE_SECTION_ROW]: unknown;
  readonly id: string;
  readonly title: string;
  readonly meta?: string | undefined;
  readonly action?: TableSectionAction | undefined;
  readonly data: ReadonlyArray<object>;
  readonly columns: ReadonlyArray<DataTableColumn<never>>;
  readonly getRowId: (row: never) => string;
  readonly rowAction: RowInteraction<never>;
  readonly hideHeaders?: boolean | undefined;
  readonly density?: DataTableDensity | undefined;
  readonly emptyLabel?: string | undefined;
};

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
): ReadonlyArray<DataTableColumn<Row>> {
  if (columns.length < 2) {
    return columns;
  }

  const first = columns[0];

  if (first === undefined || resolveTableColumn(first).role !== 'primary') {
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
  surfaceEmptyLabel: string | undefined,
): ReactNode {
  const section = rawSection as unknown as TableSectionSpec<object>;
  const alignedColumns = alignSectionColumns(section.columns);

  return (
    <section
      key={section.id}
      aria-label={section.title}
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
      <DataTable
        caption={section.title}
        hideCaption
        hideHeaders={section.hideHeaders ?? true}
        density={section.density ?? 'compact'}
        query={STATIC_SECTION_QUERY}
        rows={section.data}
        columns={alignedColumns}
        getRowId={section.getRowId}
        rowAction={section.rowAction}
        empty={<EmptyState title={section.emptyLabel ?? surfaceEmptyLabel ?? 'No items yet'} />}
      />
    </section>
  );
}

/**
 * Creates a full-bleed opaque `Surface<'collection', ParentData>` rendering one or more titled, divider-separated
 * `<DataTable />` sections (defaulting to compact 38px rows and hidden column headers) with aligned primary columns
 * across stacked sections and an automatic cold-start `<DataTablePlaceholder />`.
 */
export function tableSectionsSurface<ParentData = unknown, Row extends object = Record<string, unknown>>(
  spec: TableSectionsSurfaceSpec<ParentData, Row>,
): Surface<'collection', ParentData> {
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
          {sections.map((section, index) => renderTableSection(section, index, spec.emptyLabel))}
        </div>
      );
    },
    renderPlaceholder: () => (
      <DataTablePlaceholder
        caption={staticFirstSection?.title ?? spec.title ?? 'Items'}
        columns={
          staticFirstSection !== undefined
            ? alignSectionColumns(staticFirstSection.columns)
            : DEFAULT_SECTION_PLACEHOLDER_COLUMNS
        }
        hideHeaders={staticFirstSection?.hideHeaders ?? true}
        density={staticFirstSection?.density ?? 'compact'}
        rows={4}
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
