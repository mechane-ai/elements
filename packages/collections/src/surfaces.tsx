import type { JsonValue } from '../../content/src/json-viewer.tsx';
import { EmptyState } from '../../feedback/src/feedback.tsx';
import type { ReadState } from '../../feedback/src/read-view.tsx';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type { BoundedPageActions, OneToFour, Value } from '../../foundations/src/page-types.ts';
import { createSurface } from '../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../foundations/src/surface-descriptor.ts';
import { CollectionSection } from './collection-page.tsx';
import type { DataTableColumn } from './data-table-layout.tsx';
import type { OptionalSelection, RowInteraction, TableRowsProps } from './data-table-rows.tsx';
import { DataTablePlaceholder } from './data-table.tsx';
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
        ...(spec.window !== undefined && { window: spec.window }),
        ...(spec.pagination !== undefined && { pagination: spec.pagination }),
        ...(spec.onEndReached !== undefined && { onEndReached: spec.onEndReached }),
        ...(resolvedActions !== undefined && { actions: resolvedActions }),
        ...(resolvedSelectionActions !== undefined && { selectionActions: resolvedSelectionActions }),
        ...(spec.bulkActions !== undefined && { bulkActions: spec.bulkActions }),
        ...(spec.placeholderRows !== undefined && { placeholderRows: spec.placeholderRows }),
        layout: host.owner === 'page' ? 'fill' : 'flow',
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
