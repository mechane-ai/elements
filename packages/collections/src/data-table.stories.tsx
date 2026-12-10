import type { Meta, StoryObj } from '@storybook/react-vite';
import * as stylex from '@stylexjs/stylex';
import { FileCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge, Button, Stack, Text } from '../../core/src/index.ts';
import { CollectionPagination, CollectionToolbar, DisplayOptions, FilterChips } from './collection-controls.tsx';
import { tableColumns } from './columns.tsx';
import type { DataTableColumn } from './data-table-layout.tsx';
import { DataTableText, DataTableTextPlaceholder } from './data-table-text.tsx';
import { DataTable, DataTablePlaceholder, QueriedDataTable } from './data-table.tsx';
import { ListFooter } from './list-footer.tsx';
import { TableQueryFrame, useLocalTableQuery } from './table-query.tsx';
import type { LocalTableQuery } from './table-query.tsx';
import type { DataTableSort } from './table-results.tsx';
import { useCollectionControls } from './use-collection-controls.tsx';

const styles = stylex.create({ fillFrame: { display: 'flex', flexDirection: 'column', height: 360, minWidth: 0 } });

interface Run {
  readonly id: string;
  readonly name: string;
  readonly status: 'Complete' | 'Running';
  readonly tokens: number;
}

const runQuery = {
  mode: 'local',
  search: (run: { name: string; id: string }) => `${run.name} ${run.id}`,
  filters: [{ id: 'status', label: 'Status', value: (run: { status: string }) => run.status }],
} satisfies LocalTableQuery<Run>;

const runs: ReadonlyArray<Run> = [
  { id: 'training-a', name: 'Training / instruction tuning', status: 'Complete', tokens: 24_356 },
  { id: 'sampling-b', name: 'Sampling / evaluation', status: 'Running', tokens: 6218 },
  { id: 'training-c', name: 'Training / comparison', status: 'Complete', tokens: 18_701 },
];

const columns: ReadonlyArray<DataTableColumn<Run>> = [
  tableColumns.primary<Run, true>({ id: 'name', label: 'Name', text: (run) => run.name, canSort: true }),
  tableColumns.badge<Run>({ id: 'status', label: 'Status', value: (run) => run.status }),
  tableColumns.number<Run, true>({ id: 'tokens', label: 'Tokens', value: (run) => run.tokens, canSort: true }),
];

const displayColumns = [
  tableColumns.primary<Run>({ id: 'name', label: 'Name', text: (run) => run.name }),
  tableColumns.badge<Run>({ id: 'status', label: 'Status', value: (run) => run.status }),
  tableColumns.number<Run>({ id: 'tokens', label: 'Tokens', value: (run) => run.tokens }),
];

const emptyColumns = [
  ...displayColumns,
  tableColumns.text<Run>({ id: 'identifier', label: 'Run ID', isSecondary: true, text: (run) => run.id }),
  tableColumns.timestamp<Run>({ id: 'updated', label: 'Updated', ms: () => Date.UTC(2026, 10, 13) }),
  tableColumns.unsafeCell<Run>({
    id: 'actions',
    label: 'Actions',
    role: 'actions',
    reason: 'Storybook example demonstrating an actions column in an empty table.',
    cell: () => <Button>Review</Button>,
  }),
];

function PreparedRows() {
  const query = useLocalTableQuery(runs, runQuery);
  const [sort, setSort] = useState<DataTableSort>();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [visible, setVisible] = useState<ReadonlySet<string>>(new Set(columns.map((column) => column.id)));

  const rows = useMemo(() => {
    if (sort === undefined) {
      return query.rows;
    }

    return query.rows.toSorted((first, second) => {
      const comparison =
        sort.columnId === 'tokens' ? first.tokens - second.tokens : first.name.localeCompare(second.name, 'en-US');

      return sort.direction === 'ascending' ? comparison : -comparison;
    });
  }, [query.rows, sort]);

  const controls = useCollectionControls({
    isReady: true,
    label: 'Run controls',
    search: query.search,
    filters: query.filters,
    display: (
      <DisplayOptions
        options={columns.map((column) => ({
          id: column.id,
          label: column.label,
          isChecked: visible.has(column.id),
          isRequired: column.id === 'name',
        }))}
        onChange={(id, shown) => {
          const next = new Set(visible);

          if (shown) {
            next.add(id);
          } else {
            next.delete(id);
          }

          setVisible(next);
        }}
        onReset={() => setVisible(new Set(columns.map((column) => column.id)))}
      />
    ),
  });

  return (
    <TableQueryFrame search filters isFiltered={query.isFiltered}>
      <CollectionToolbar label="Run controls" actions={controls.actions}>
        {controls.chips}
      </CollectionToolbar>
      <QueriedDataTable
        query={{ mode: 'frame' }}
        rows={rows}
        columns={columns.filter((column) => visible.has(column.id))}
        getRowId={(run) => run.id}
        caption="Runs — all results"
        empty="No runs match this search."
        rowAction={{ href: (run) => `#${run.id}`, label: (run) => `Open ${run.name}` }}
        sort={sort}
        onSortChange={setSort}
        selectedIds={selected}
        onSelectionChange={setSelected}
        selectionLabel={(run) => `Select ${run.name}`}
        pagination={{
          description: `${rows.length} results · ${selected.size} selected`,
          previous: { disabled: true, onClick: () => undefined },
          next: { disabled: true, onClick: () => undefined },
        }}
      />
    </TableQueryFrame>
  );
}

const meta = {
  title: 'Collections/Data table',
  component: DataTable,
  subcomponents: {
    DataTableText,
    DataTableTextPlaceholder,
    DataTablePlaceholder,
    CollectionToolbar,
    FilterChips,
    DisplayOptions,
    CollectionPagination,
    ListFooter,
  },
  parameters: {
    docs: {
      description: {
        component:
          'Each table declares a query owner. Supply searchable values and filter dimensions for complete local data, controlled callbacks for remote queries, or a frame with matching controls. Static summaries explicitly describe their exception. Sorting, pagination and selection remain controlled. Every column declares a role: primary, text and status align at the start; number, timestamp and actions align at the end. Primary columns absorb remaining width. Numeric identifiers use text. Use width only for a concrete content need. Ordinary rows stay 48px high with primary and text strings truncated; use rowSizing="content" for multiline details or larger controls. DataTableText truncates primary and secondary strings beside an optional leading icon. Its trailing slot keeps a badge next to the primary label while the text truncates. DataTablePlaceholder reuses the supplied column roles, metadata and row sizing. DataTableTextPlaceholder shares the text cell geometry. Both are noninteractive decoration; AsyncRegion owns their visibility. Arbitrary composed cells own their text layout. rowAction stretches the first visible primary cell’s native link or button across noninteractive cells and adds arrow-key navigation; supply a complete label for its tooltip. Links retain native modifier and middle clicks. Button row actions accept disabled for unavailable operations. onRowHighlightChange reports pointer or keyboard inspection by stable row ID, independently of activeRowId and selection. Keyboard focus takes over from an earlier hover; leaving the table restores its focused row. Use focusRowId to return to the shared primary action after inspection. Embedded controls and selection stay independent. The table renders supplied order and reports sort intent. CollectionToolbar owns its 16px inset and separator, and omits an empty bar. DisplayOptions reports supplied choices through one icon menu, disables required choices, and invokes the application’s reset callback. Apply the choices to the rendered columns; the control does not transform records. Pass pagination to DataTable for page controls named for the collection. Set resultStatus from the data owner so an agent can distinguish pending or failed reads from settled results. Query collection-results by kind and caption for the mounted record labels, stable row IDs, sort and page state. Activate the matching row link or button through its own press action. Use ListFooter for a result summary with application-defined cursor actions. A cursor does not imply a page count. Inspect narrow tables through their named horizontal scroll region.',
      },
    },
  },
} satisfies Meta<typeof DataTable>;

export default meta;
type Story = StoryObj;

export const Controlled: Story = { render: () => <PreparedRows /> };

function LinkedInspection() {
  const [highlightedId, setHighlightedId] = useState<string>();
  const [activeId, setActiveId] = useState<string>();
  const [focusRowId, setFocusRowId] = useState<string>();
  const [isDisabled, setDisabled] = useState(false);

  return (
    <Stack>
      <Text>
        Highlighted: {highlightedId ?? 'none'} · Inspected: {activeId ?? 'none'}
      </Text>
      <Button onClick={() => setDisabled(!isDisabled)}>
        {isDisabled ? 'Enable inspection' : 'Disable inspection'}
      </Button>
      {activeId !== undefined && (
        <Button
          onClick={() => {
            setFocusRowId(activeId);
            setActiveId(undefined);
          }}
        >
          Return to inspected row
        </Button>
      )}
      <QueriedDataTable
        query={runQuery}
        rows={runs}
        columns={displayColumns}
        getRowId={(run) => run.id}
        caption="Runs with linked inspection"
        empty="No runs."
        activeRowId={activeId}
        focusRowId={focusRowId}
        onRowHighlightChange={setHighlightedId}
        rowAction={{
          label: (run) => `Inspect ${run.name}`,
          disabled: isDisabled,
          onActivate: (run) => {
            setFocusRowId(undefined);
            setActiveId(run.id);
          },
        }}
      />
    </Stack>
  );
}

export const RowInspection: Story = { render: () => <LinkedInspection /> };

type ReviewRecord = {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly count: number;
  readonly updatedMs: number;
};

const reviewRecords: ReadonlyArray<ReviewRecord> = [
  {
    id: '1042',
    name: 'Release checklist for production readiness and recorded artifact verification',
    status: 'Ready',
    count: 12,
    updatedMs: Date.UTC(2026, 10, 4),
  },
  { id: '8', name: 'Quarterly plan', status: 'In review', count: 3, updatedMs: Date.UTC(2026, 10, 3) },
];

const reviewColumns = [
  tableColumns.unsafeCell<ReviewRecord>({
    id: 'name',
    label: 'Name',
    role: 'primary',
    reason: 'Demonstrates DataTableText with trailing badge inside a primary cell.',
    cell: (record) => (
      <DataTableText secondary={`Record ${record.id}`} trailing={<Badge>Automatic</Badge>}>
        {record.name}
      </DataTableText>
    ),
  }),
  tableColumns.identifier<ReviewRecord>({ id: 'identifier', label: 'Record ID', value: (record) => record.id }),
  tableColumns.badge<ReviewRecord>({ id: 'status', label: 'Status', value: (record) => record.status }),
  tableColumns.number<ReviewRecord>({ id: 'count', label: 'Reviews', value: (record) => record.count }),
  tableColumns.timestamp<ReviewRecord>({ id: 'updated', label: 'Updated', ms: (record) => record.updatedMs }),
  tableColumns.unsafeCell<ReviewRecord>({
    id: 'actions',
    label: 'Actions',
    role: 'actions',
    reason: 'Demonstrates an inline row action column.',
    cell: () => <Button>Review</Button>,
  }),
];

export const ColumnRoles: Story = {
  render: () => (
    <QueriedDataTable<ReviewRecord>
      query={runQuery}
      rows={reviewRecords}
      columns={reviewColumns}
      getRowId={(record) => record.id}
      rowAction={{ href: (record) => `#${record.id}`, label: (record) => `Open ${record.name}` }}
      caption="Records awaiting review"
      empty="No records await review."
    />
  ),
};

export const Empty: Story = {
  parameters: {
    docs: {
      description: { story: 'Empty feedback wraps to the table viewport and stays visible while wide columns scroll.' },
    },
  },
  render: () => (
    <QueriedDataTable
      query={runQuery}
      rows={[]}
      columns={emptyColumns}
      getRowId={(run) => run.id}
      caption="Runs — no results"
      empty="No runs match these filters. Clear a filter or choose another date range to see recorded runs."
    />
  ),
};

export const EmptyFill: Story = {
  render: () => (
    <div {...stylex.props(styles.fillFrame)}>
      <QueriedDataTable
        query={runQuery}
        rows={[]}
        columns={emptyColumns}
        getRowId={(run) => run.id}
        caption="Runs — empty collection"
        empty={
          <Stack>
            <Text>No runs match these filters.</Text>
            <Text>Clear a filter or choose another date range to see recorded runs.</Text>
          </Stack>
        }
        window={{ height: 'fill' }}
      />
    </div>
  ),
};

export const Windowed: Story = {
  render: () => (
    <QueriedDataTable
      query={runQuery}
      rows={Array.from({ length: 1000 }, (_, index) => ({
        id: `sample-${index}`,
        name: `Evaluation sample ${index + 1}`,
        status: 'Complete' as const,
        tokens: 240 + index,
      }))}
      columns={displayColumns}
      getRowId={(run) => run.id}
      caption="1,000 prepared samples"
      empty="No samples"
      rowAction={{ href: (run) => `#${run.id}`, label: (run) => `Open ${run.name}` }}
      window={{ height: 360 }}
    />
  ),
};

const longLabelColumns = [
  tableColumns.unsafeCell<Run>({
    id: 'name',
    label: 'Evaluation name and source reference',
    role: 'primary',
    reason: 'Demonstrates DataTableText with leading icon and secondary subtitle.',
    cell: (run) => (
      <DataTableText leading={<FileCheck size={16} />} secondary="Recorded against the repository’s current definition">
        {run.name}
      </DataTableText>
    ),
  }),
  tableColumns.badge<Run>({ id: 'status', label: 'Latest recorded result', value: (run) => run.status }),
  tableColumns.number<Run>({ id: 'tokens', label: 'Tokens', value: (run) => run.tokens }),
];

export const LongLabels: Story = {
  render: () => (
    <QueriedDataTable<Run>
      query={runQuery}
      rows={[
        {
          id: 'restore',
          name: 'Verify the restored repository and compare every recorded artifact against its immutable manifest',
          status: 'Complete',
          tokens: 128_456,
        },
        { id: 'short', name: 'Hi', status: 'Complete', tokens: 1 },
        {
          id: 'path',
          name: 'packages/production-verification/src/restore/checks/repository-artifact-integrity.ts',
          status: 'Running',
          tokens: 6218,
        },
      ]}
      columns={longLabelColumns}
      rowAction={{ href: (run) => `#${run.id}`, label: (run) => `Open ${run.name}` }}
      getRowId={(run) => run.id}
      caption="Recorded runs with long titles"
      empty="No recorded runs"
    />
  ),
};

export const Narrow: Story = { ...LongLabels, globals: { viewport: { value: 'narrow', isRotated: false } } };

type ImportRow = { readonly id: string; readonly name: string; readonly detail: string; readonly complete: boolean };

const importColumns = [
  tableColumns.primary<ImportRow>({ id: 'name', label: 'Import', text: (row) => row.name }),
  tableColumns.text<ImportRow>({ id: 'detail', label: 'Latest result', width: 320, text: (row) => row.detail }),
  tableColumns.unsafeCell<ImportRow>({
    id: 'action',
    label: 'Action',
    role: 'actions',
    reason: 'Demonstrates a per-row retry button in a content-sized table.',
    cell: (row) => <Button disabled={row.complete}>Retry</Button>,
  }),
];

export const OperationalDetails: Story = {
  render: () => (
    <QueriedDataTable<ImportRow>
      query={{
        mode: 'local',
        search: (row) => `${row.name} ${row.detail}`,
        filters: [{ id: 'status', label: 'Status', value: (row) => (row.complete ? 'Complete' : 'Incomplete') }],
      }}
      rowSizing="content"
      rows={[
        { id: 'complete', name: 'Release notes', detail: 'All records are available.', complete: true },
        {
          id: 'retry',
          name: 'Quarterly review',
          detail:
            'The source stopped responding before its last page arrived. Retry to continue from the saved position.',
          complete: false,
        },
      ]}
      columns={importColumns}
      getRowId={(row) => row.id}
      caption="Import health"
      empty="No imports."
    />
  ),
};

export const Placeholder: Story = {
  render: () => <DataTablePlaceholder caption="Loading records" columns={columns} />,
};

export const TextPlaceholder: Story = {
  render: () => (
    <Stack>
      <DataTableText leading={<FileCheck size={16} />} secondary="Recorded summary">
        Release review
      </DataTableText>
      <DataTableTextPlaceholder leading={<FileCheck size={16} />} isSecondary />
      <DataTableText leading={null} trailing={false}>
        No adornment
      </DataTableText>
      <DataTableTextPlaceholder leading={false} />
    </Stack>
  ),
};

export const CursorStates: Story = {
  render: () => (
    <Stack>
      <ListFooter
        actions={
          <>
            <Button disabled>Previous</Button>
            <Button>Next</Button>
          </>
        }
      >
        First page
      </ListFooter>
      <ListFooter
        actions={
          <>
            <Button>Previous</Button>
            <Button disabled>Next</Button>
          </>
        }
      >
        Last recorded page
      </ListFooter>
    </Stack>
  ),
};
