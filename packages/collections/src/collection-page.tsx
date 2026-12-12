import * as stylex from '@stylexjs/stylex';
import { dispatch } from '@ui-sdk/core';
import { ArrowLeft, CircleAlert } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, IconButton } from '../../core/src/index.ts';
import { StyledRouteLink } from '../../core/src/route-link.tsx';
import { SectionHeading } from '../../core/src/section-heading.tsx';
import { AsyncRegion } from '../../feedback/src/async-region.tsx';
import { EmptyState } from '../../feedback/src/index.ts';
import type { FreshnessState, PageRead, ReadState } from '../../feedback/src/index.ts';
import { InternalReadView as ReadView } from '../../feedback/src/read-view.tsx';
import { conditions } from '../../foundations/src/constants.stylex.ts';
import type { NonLoadingLabel } from '../../foundations/src/labels.ts';
import type {
  AlertSpec,
  BoundedPageActions,
  PageBody,
  RemovedPageSlots,
  StatusSpec,
  Value,
} from '../../foundations/src/page-types.ts';
import { useTabBarActionsSlot } from '../../foundations/src/tab-bar-actions-context.tsx';
import { colors, controls, spacing } from '../../foundations/src/tokens.stylex.ts';
import { CollectionLayout } from '../../layout/src/collection-layout.tsx';
import { PageHost } from '../../layout/src/page-host.tsx';
import type { PageBack, PageBreadcrumb } from '../../layout/src/page-host.tsx';
import { PageLayout } from '../../layout/src/page-layout.tsx';
import { renderPageActions } from '../../layout/src/workspace-page.tsx';
import type { PageActions, PageReadInput } from '../../layout/src/workspace-page.tsx';
import { Popover } from '../../overlays/src/index.ts';
import { BulkSelectionBar } from './bulk-selection-bar.tsx';
import { CollectionToolbar } from './collection-controls.tsx';
import type { CollectionFilter } from './collection-filters.tsx';
import { withColumnSortable } from './data-table-layout.tsx';
import type { DataTableColumn } from './data-table-layout.tsx';
import { TableRows } from './data-table-rows.tsx';
import type { OptionalSelection, RowInteraction, SortProperties, TableRowsProps } from './data-table-rows.tsx';
import { DataTablePlaceholder } from './data-table.tsx';
import type { AtomicTableQuery, CollectionQueryFilters } from './query-codec.ts';
import type { CollectionSearch } from './query-controls.tsx';
import type { CollectionBulkAction } from './selection.ts';
import { atomicTableControls, controlledTableControls, useLocalTableQuery } from './table-query.tsx';
import type { ControlledTableQuery, LocalTableQuery } from './table-query.tsx';
import type { DataTableSortDetails } from './table-results.tsx';
import type { DataTableSort } from './table-sort.ts';
import { useCollectionControls } from './use-collection-controls.tsx';
import type { CollectionControlsProps } from './use-collection-controls.tsx';

const styles = stylex.create({
  page: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0, minHeight: 0 },
  section: { minWidth: 0 },
  sectionFill: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0, minHeight: 0 },
  controlsHost: { display: 'flex', alignItems: 'center', minWidth: 0, flexShrink: 1 },
  back: {
    'display': 'inline-flex',
    'alignItems': 'center',
    'gap': spacing.sm,
    'minHeight': controls.coarseTarget,
    'minWidth': 0,
    'maxWidth': '100%',
    'color': colors.ink,
    'textDecorationLine': 'none',
    ':hover': { textDecorationLine: { [conditions.hoverPointer]: 'underline' } },
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: -2,
    },
  },
  backIcon: { flexShrink: 0 },
  backLabel: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
});

/**
 * @deprecated Prefer canonical `ReadState<ReadonlyArray<Row>>` from `@mechane-ai/elements/feedback`. Retain rows,
 * including an empty result, only while the same dataset remains authorized.
 */
export type CollectionRead<Row> =
  | { readonly state: 'ready'; readonly rows: ReadonlyArray<Row> }
  | { readonly state: 'pending'; readonly rows?: ReadonlyArray<Row> }
  | { readonly state: 'failed'; readonly failure: ReactNode; readonly rows?: ReadonlyArray<Row> };

/** Accepted read input for `CollectionPage` and `CollectionSection`: canonical `ReadState` or deprecated `CollectionRead`. */
export type CollectionReadInput<Row> = ReadState<ReadonlyArray<Row>> | CollectionRead<Row>;

export type CollectionBack = {
  readonly label: string;
  readonly href: string;
  readonly onBack?: (() => void) | undefined;
};

type FlexibleSortProperties<Row> = {
  readonly columns: ReadonlyArray<DataTableColumn<Row>>;
  readonly sort?: DataTableSort | undefined;
  readonly onSortChange?: ((sort: DataTableSort | undefined, details: DataTableSortDetails) => void) | undefined;
};

type QueryAndSortProps<Row, Filters extends CollectionQueryFilters = CollectionQueryFilters> =
  | ({
      readonly query: LocalTableQuery<Row>;
      readonly pagination?: never;
      readonly onEndReached?: never;
      readonly loadMore?: never;
    } & FlexibleSortProperties<Row>)
  | ({ readonly query: AtomicTableQuery<Filters> } & FlexibleSortProperties<Row> &
      Pick<TableRowsProps<Row>, 'pagination' | 'onEndReached' | 'loadMore'>)
  | ({ readonly query: ControlledTableQuery } & SortProperties<Row> &
      Pick<TableRowsProps<Row>, 'pagination' | 'onEndReached' | 'loadMore'>);

type CollectionBaseProps<
  Row,
  Filters extends CollectionQueryFilters = CollectionQueryFilters,
> = OptionalSelection<Row> &
  QueryAndSortProps<Row, Filters> &
  Pick<
    TableRowsProps<Row>,
    | 'getRowId'
    | 'empty'
    | 'filteredEmpty'
    | 'activeRowId'
    | 'focusRowId'
    | 'onRowHighlightChange'
    | 'hideHeaders'
    | 'rowSizing'
    | 'density'
    | 'window'
    | 'footer'
    | 'endContent'
  > & {
    readonly rowAction: RowInteraction<Row>;
    /** Screen-reader table caption (always visually hidden). Never use for visible explanatory prose. */
    readonly caption?: string | undefined;
    readonly read: CollectionReadInput<Row>;
    /** Expected route/entity identity forwarded to `ReadView`; mismatched reads fall back to a cold placeholder. */
    readonly resourceKey?: string | undefined;
    /** Inline error heading used when `read` is a `ReadState` in the `'failed'` state. */
    readonly errorTitle?: string | undefined;
    readonly retryLabel?: string | undefined;
    readonly actions?: PageActions | undefined;
    readonly freshness?: FreshnessState | undefined;
    /** Selection-scoped header actions displayed automatically when one or more rows are selected. */
    readonly selectionActions?: PageActions | undefined;
    /** Scoped bulk mutation actions receiving an immutable `SelectionSnapshot` captured at action/confirm open time. */
    readonly bulkActions?: ReadonlyArray<CollectionBulkAction> | undefined;
    /** Custom heading for the default filtered-empty state while preserving the built-in Clear filters action. */
    readonly filteredEmptyTitle?: string | undefined;
    /** Approximate the initial page size when reserving the cold read's row geometry. */
    readonly placeholderRows?: number;
  };

type CollectionProps<
  Row,
  Title extends string = string,
  Filters extends CollectionQueryFilters = CollectionQueryFilters,
> = CollectionBaseProps<Row, Filters> & { readonly title?: (Title & NonLoadingLabel<Title>) | undefined };

/** Unified props for `CollectionPage` (record index pages using `collectionSurface`). */
export type CollectionPageProps<
  Data = void,
  TabId extends string = string,
  Label extends string = string,
> = RemovedPageSlots &
  PageReadInput<Data> & {
    readonly title: Value<NoInfer<Data>, string>;
    readonly back?: PageBack | undefined;
    readonly breadcrumbs?: ReadonlyArray<PageBreadcrumb> | undefined;
    readonly actions?: Value<NoInfer<Data>, BoundedPageActions<Label>> | undefined;
    readonly status?: Value<NoInfer<Data>, StatusSpec | null> | undefined;
    readonly alert?: Value<NoInfer<Data>, AlertSpec<Label> | null> | undefined;
    readonly body: PageBody<NoInfer<Data>, 'collection', TabId>;
    readonly freshness?: FreshnessState | undefined;
    readonly errorTitle?: string | undefined;
    readonly retryLabel?: string | undefined;
    readonly scrollRestorationId?: string | undefined;
    readonly facts?: never;
    readonly summary?: never;
    readonly properties?: never;
  };

export type CollectionSectionProps<
  Row,
  Title extends string = string,
  Filters extends CollectionQueryFilters = CollectionQueryFilters,
> = CollectionBaseProps<Row, Filters> & {
  readonly title?: (Title & NonLoadingLabel<Title>) | undefined;
  readonly id?: string;
  /** `flow` (default) sizes to content inside a record/tab; `fill` stretches to the full remaining viewport height. */
  readonly layout?: 'flow' | 'fill' | undefined;
  /** Force rendering the section heading even when hosted in a tabbed view with a tab-bar actions slot. */
  readonly showHeader?: boolean | undefined;
};

type Surface =
  | {
      readonly kind: 'page';
      readonly back: CollectionBack | undefined;
      readonly navigation: ComponentProps<typeof PageLayout>['navigation'];
    }
  | {
      readonly kind: 'section';
      readonly id: string | undefined;
      readonly layout: 'flow' | 'fill';
      readonly showHeader: boolean | undefined;
    };

type QueryResult<Row> = {
  readonly rows: ReadonlyArray<Row>;
  readonly filters: ReadonlyArray<CollectionFilter>;
  readonly search: CollectionSearch | undefined;
  readonly isFiltered: boolean;
  readonly chips?: CollectionControlsProps['chips'];
  readonly onClearAll?: (() => void) | undefined;
  readonly sort?: DataTableSort | undefined;
  readonly onSortChange?: ((sort: DataTableSort | undefined, details: DataTableSortDetails) => void) | undefined;
  readonly sortableColumns?: ReadonlyArray<string> | undefined;
};

const noRows: ReadonlyArray<never> = [];

function isCanonicalReadState<Row>(input: CollectionReadInput<Row>): input is ReadState<ReadonlyArray<Row>> {
  return 'status' in input;
}

function resolveCanonicalRead<Row>(
  input: ReadState<ReadonlyArray<Row>>,
  resourceKey: string | undefined,
): ReadState<ReadonlyArray<Row>> {
  const isResourceMismatch =
    resourceKey !== undefined && input.resourceKey !== undefined && input.resourceKey !== resourceKey;

  return isResourceMismatch ? { status: 'pending', resourceKey } : input;
}

/**
 * Full-width primary index page archetype accepting closed `'collection'` surfaces (single or tabbed) with the
 * unified 5-page slot grammar (`title`, `read`, `actions`, `status`, `alert`, `body`).
 */
export function CollectionPage<Data = void, TabId extends string = string, Label extends string = string>(
  props: CollectionPageProps<Data, TabId, Label>,
): ReactNode {
  return (
    <PageHost
      archetype="collection"
      title={props.title}
      read={props.read as PageRead<Data> | undefined}
      back={props.back}
      breadcrumbs={props.breadcrumbs}
      actions={props.actions as Value<Data, BoundedPageActions> | undefined}
      status={props.status}
      alert={props.alert as Value<Data, AlertSpec | null> | undefined}
      body={props.body}
      freshness={props.freshness}
      errorTitle={props.errorTitle}
      retryLabel={props.retryLabel}
      scrollRestorationId={props.scrollRestorationId}
    />
  );
}

/**
 * A full-width collection within a record or tab. Omit `title` inside a named tab to avoid repeating the tab label;
 * query controls hoist automatically into the top tab bar.
 */
export function CollectionSection<
  Row extends object,
  Title extends string = string,
  Filters extends CollectionQueryFilters = CollectionQueryFilters,
>({ id, layout = 'flow', showHeader, ...props }: CollectionSectionProps<Row, Title, Filters>): ReactNode {
  return <Collection {...props} surface={{ kind: 'section', id, layout, showHeader }} />;
}

function Collection<
  Row extends object,
  Title extends string = string,
  Filters extends CollectionQueryFilters = CollectionQueryFilters,
>(props: CollectionProps<Row, Title, Filters> & { readonly surface: Surface }): ReactNode {
  const canonicalRead = isCanonicalReadState(props.read)
    ? resolveCanonicalRead(props.read, props.resourceKey)
    : undefined;
  const legacyRead = isCanonicalReadState(props.read) ? undefined : props.read;
  const rows = (canonicalRead !== undefined ? canonicalRead.data : legacyRead?.rows) ?? noRows;

  if (props.query.mode === 'local') {
    return (
      <LocalCollection
        collection={props as unknown as CollectionProps<Row>}
        canonicalRead={canonicalRead}
        legacyRead={legacyRead}
        rows={rows}
        query={props.query}
        surface={props.surface}
      />
    );
  }

  const result: QueryResult<Row> =
    props.query.mode === 'atomic'
      ? {
          ...atomicTableControls(props.query),
          ...(props.query.sortableColumns !== undefined && { sortableColumns: props.query.sortableColumns }),
          rows,
        }
      : { ...controlledTableControls(props.query), rows };

  return (
    <CollectionFrame
      collection={props as unknown as CollectionProps<Row>}
      canonicalRead={canonicalRead}
      legacyRead={legacyRead}
      result={result}
      surface={props.surface}
    />
  );
}

function LocalCollection<Row extends object>({
  collection,
  canonicalRead,
  legacyRead,
  rows,
  query,
  surface,
}: {
  readonly collection: CollectionProps<Row>;
  readonly canonicalRead: ReadState<ReadonlyArray<Row>> | undefined;
  readonly legacyRead: CollectionRead<Row> | undefined;
  readonly rows: ReadonlyArray<Row>;
  readonly query: LocalTableQuery<Row>;
  readonly surface: Surface;
}): ReactNode {
  const result = useLocalTableQuery(rows, query, {
    columns: collection.columns,
    sort: collection.sort,
    onSortChange: collection.onSortChange,
  });

  return (
    <CollectionFrame
      collection={collection}
      canonicalRead={canonicalRead}
      legacyRead={legacyRead}
      result={result}
      surface={surface}
    />
  );
}

function CollectionFrame<Row extends object>({
  collection,
  canonicalRead,
  legacyRead,
  result,
  surface,
}: {
  readonly collection: CollectionProps<Row>;
  readonly canonicalRead: ReadState<ReadonlyArray<Row>> | undefined;
  readonly legacyRead: CollectionRead<Row> | undefined;
  readonly result: QueryResult<Row>;
  readonly surface: Surface;
}): ReactNode {
  const {
    title,
    caption: suppliedCaption,
    read: _rawRead,
    resourceKey,
    errorTitle,
    retryLabel,
    actions,
    freshness,
    selectionActions,
    bulkActions,
    placeholderRows,
    empty,
    filteredEmpty,
    filteredEmptyTitle,
    query,
    window: suppliedWindow,
    columns: suppliedColumns,
    sort: suppliedSort,
    onSortChange: suppliedOnSortChange,
    ...table
  } = collection;

  const resolvedTitle = title ?? suppliedCaption ?? 'Items';
  const caption = suppliedCaption ?? resolvedTitle;
  const tabBarSlot = useTabBarActionsSlot();
  const isFillViewport = surface.kind === 'page' || surface.layout === 'fill';
  const window = suppliedWindow ?? (isFillViewport ? { height: 'fill' as const } : undefined);
  const viewport = window === undefined ? {} : { window };

  const readStatus: 'ready' | 'pending' | 'failed' =
    canonicalRead !== undefined ? canonicalRead.status : (legacyRead?.state ?? 'ready');
  const hasRows = canonicalRead !== undefined ? canonicalRead.data !== undefined : legacyRead?.rows !== undefined;
  const canQuery = hasRows || query.mode === 'controlled' || query.mode === 'atomic';
  const hasSelection = table.selectedIds !== undefined && table.selectedIds.size > 0;

  const columns: ReadonlyArray<DataTableColumn<Row>> =
    result.sortableColumns === undefined
      ? suppliedColumns
      : suppliedColumns.map((column) =>
          withColumnSortable(column, result.sortableColumns?.includes(column.id) === true),
        );

  const resolvedSort = result.onSortChange !== undefined ? (suppliedSort ?? result.sort) : suppliedSort;
  const resolvedOnSortChange = result.onSortChange ?? suppliedOnSortChange;
  const sortBinding =
    resolvedOnSortChange !== undefined
      ? { columns, sort: resolvedSort, onSortChange: resolvedOnSortChange }
      : { columns: columns as ReadonlyArray<DataTableColumn<Row> & { readonly canSort?: false }> };

  const collectionControls = useCollectionControls({
    label: `${resolvedTitle} controls`,
    ...(result.search !== undefined && { search: result.search }),
    filters: result.filters,
    ...(result.chips !== undefined && { chips: result.chips }),
    ...(result.onClearAll !== undefined && { onClearAll: result.onClearAll }),
    isReady: canQuery,
    isPlaceholder: !canQuery && readStatus === 'pending',
  });

  const activeActions = hasSelection && selectionActions !== undefined ? selectionActions : actions;

  const typedHeaderActions = renderPageActions({ actions: activeActions, freshness });

  const hasLegacyStaleRefreshFailure = legacyRead !== undefined && hasRows && legacyRead.state === 'failed';
  const hasHeaderActions =
    collectionControls.actions !== undefined || typedHeaderActions !== undefined || hasLegacyStaleRefreshFailure;

  const headerActions = hasHeaderActions ? (
    <>
      {collectionControls.actions !== undefined && (
        <span data-mechane-collection-controls="" {...stylex.props(styles.controlsHost)}>
          {collectionControls.actions}
        </span>
      )}
      {typedHeaderActions}
      {hasLegacyStaleRefreshFailure && (
        <Popover.Root>
          <Popover.Trigger render={<IconButton aria-label={`Could not refresh ${resolvedTitle}`} />}>
            <CircleAlert size={16} aria-hidden />
          </Popover.Trigger>
          <Popover.Popup align="end">
            <Popover.Title>Refresh failed</Popover.Title>
            {legacyRead.failure}
          </Popover.Popup>
        </Popover.Root>
      )}
    </>
  ) : undefined;

  const placeholder = (
    <DataTablePlaceholder
      caption={caption}
      columns={columns}
      hasSelectionColumn={table.selectedIds !== undefined}
      footer={table.footer}
      {...(table.pagination !== undefined && { pagination: table.pagination })}
      {...(table.hideHeaders !== undefined && { hideHeaders: table.hideHeaders })}
      {...(placeholderRows !== undefined && { rows: placeholderRows })}
      {...(table.rowSizing !== undefined && { rowSizing: table.rowSizing })}
      {...(table.density !== undefined && { density: table.density })}
      {...viewport}
    />
  );

  const defaultFilteredEmpty = (
    <EmptyState
      title={filteredEmptyTitle ?? 'No matching items'}
      action={
        <Button variant="outline" density="compact" onClick={collectionControls.clearAll}>
          Clear filters
        </Button>
      }
    />
  );

  const tableRowsElement = (
    <TableRows
      {...table}
      {...sortBinding}
      {...viewport}
      caption={caption}
      hideCaption
      rows={result.rows}
      resultStatus={readStatus}
      empty={result.isFiltered ? (filteredEmpty ?? defaultFilteredEmpty) : empty}
    />
  );

  const selectionBar =
    hasSelection && table.selectedIds !== undefined && table.onSelectionChange !== undefined ? (
      <BulkSelectionBar
        selectedIds={table.selectedIds}
        scope={table.selectionScope ?? 'page'}
        totalMatchingCount={table.totalMatchingCount}
        onScopeChange={table.onSelectionScopeChange}
        onClearSelection={() => {
          if (table.onSelectionChange !== undefined) {
            const onSelectionChange = table.onSelectionChange;

            dispatch({ options: () => ({ onSelectionChange }) }, 'onSelectionChange', new Set<string>(), {
              reason: 'imperative',
            });
          }

          table.onSelectionScopeChange?.('page');
        }}
        bulkActions={bulkActions}
      />
    ) : null;

  const chips = collectionControls.chips !== false && (
    <CollectionToolbar label="Applied filters">{collectionControls.chips}</CollectionToolbar>
  );

  const headerStrip =
    selectionBar !== null || chips !== false ? (
      <>
        {selectionBar}
        {chips}
      </>
    ) : undefined;

  const body =
    canonicalRead !== undefined ? (
      <ReadView
        label={`Loading ${resolvedTitle}`}
        read={canonicalRead}
        placeholder={placeholder}
        {...(resourceKey !== undefined && { resourceKey })}
        errorTitle={errorTitle ?? `Could not load ${resolvedTitle.toLowerCase()}`}
        {...(retryLabel !== undefined && { retryLabel })}
        render={() => tableRowsElement}
      />
    ) : (
      <AsyncRegion
        label={`Loading ${resolvedTitle}`}
        placeholder={placeholder}
        {...(resourceKey !== undefined && { resourceKey })}
        {...(!hasRows && legacyRead?.state === 'pending'
          ? { state: 'pending' as const }
          : !hasRows && legacyRead?.state === 'failed'
            ? { state: 'failed' as const, children: legacyRead.failure }
            : { state: 'ready' as const, children: tableRowsElement })}
      />
    );

  if (surface.kind === 'page') {
    const pageTitle =
      surface.back === undefined ? (
        resolvedTitle
      ) : (
        <StyledRouteLink
          href={surface.back.href}
          {...stylex.props(styles.back)}
          onClick={(event) => {
            const hasCommand = event.metaKey || event.ctrlKey;
            const hasAlternate = event.shiftKey || event.altKey;
            const isModified = hasCommand || hasAlternate;
            const isNotPrimary = event.defaultPrevented || event.button !== 0;

            if (surface.back?.onBack === undefined || isModified || isNotPrimary) {
              return;
            }

            event.preventDefault();
            surface.back.onBack();
          }}
        >
          <ArrowLeft size={16} aria-hidden {...stylex.props(styles.backIcon)} />
          <span {...stylex.props(styles.backLabel)}>{surface.back.label}</span>
        </StyledRouteLink>
      );

    return (
      <div
        data-mechane-page="collection"
        data-mechane-bleed="full"
        data-mechane-block="collection"
        {...collectionControls.findRegion}
        {...stylex.props(styles.page)}
      >
        <PageLayout
          title={pageTitle}
          showBreadcrumb={surface.back !== undefined}
          actions={headerActions}
          navigation={surface.navigation}
        >
          <CollectionLayout header={headerStrip}>{body}</CollectionLayout>
        </PageLayout>
      </div>
    );
  }

  const shouldHoistActions = tabBarSlot !== null && surface.showHeader !== true;
  const shouldRenderSectionHeading =
    !shouldHoistActions && (surface.showHeader === true || title !== undefined || hasHeaderActions);

  return (
    <div
      data-mechane-surface="collection"
      data-mechane-bleed="full"
      data-mechane-block="collection"
      {...collectionControls.findRegion}
      {...stylex.props(surface.layout === 'fill' ? styles.sectionFill : styles.section)}
    >
      {shouldHoistActions
        ? headerActions !== undefined && createPortal(headerActions, tabBarSlot)
        : shouldRenderSectionHeading && (
            <SectionHeading id={surface.id} title={resolvedTitle} actions={headerActions} />
          )}
      {surface.layout === 'fill' ? (
        <CollectionLayout header={headerStrip}>{body}</CollectionLayout>
      ) : (
        <>
          {headerStrip}
          {body}
        </>
      )}
    </div>
  );
}
