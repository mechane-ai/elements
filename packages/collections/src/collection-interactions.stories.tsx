import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { PageRead } from '../../feedback/src/index.ts';
import { PageLayout } from '../../layout/src/page-layout.tsx';
import { CollectionPage, CollectionSection } from './collection-page.tsx';
import { tableColumns } from './columns.tsx';
import type { DataTableColumn } from './data-table-layout.tsx';
import { collectionSurface } from './surfaces.tsx';

type RecordRow = { readonly id: string; readonly name: string; readonly status: string };
type CollectionExampleProps = { readonly state?: 'ready' | 'pending' | 'failed'; readonly hasNavigation?: boolean };

const records: ReadonlyArray<RecordRow> = [
  { id: 'design', name: 'Design', status: 'active' },
  { id: 'engineering', name: 'Engineering', status: 'active' },
  { id: 'research', name: 'Research', status: 'archived' },
];

const columns: ReadonlyArray<DataTableColumn<RecordRow>> = [
  tableColumns.primary<RecordRow>({ id: 'name', label: 'Project', text: (record) => record.name }),
  tableColumns.status<RecordRow>({
    id: 'status',
    label: 'Status',
    value: (record) => record.status,
    tone: (record) => (record.status === 'active' ? 'positive' : 'neutral'),
  }),
];

const query = {
  mode: 'local',
  search: (row: RecordRow) => row.name,
  filters: [{ id: 'status', label: 'Status', value: (row: RecordRow) => row.status }],
} as const;

const table = {
  query,
  columns,
  getRowId: (row: RecordRow) => row.id,
  rowAction: { href: (row: RecordRow) => `#projects/${row.id}`, label: (row: RecordRow) => `Open ${row.name}` },
  empty: 'No projects.',
};

const projectsSurface = collectionSurface<RecordRow, ReadonlyArray<RecordRow>>({
  data: (rows) => rows,
  columns,
  query,
  getRowId: (row) => row.id,
  rowAction: { href: (row) => `#projects/${row.id}`, label: (row) => `Open ${row.name}` },
  emptyTitle: 'No projects.',
});

function CollectionExample({ state = 'ready', hasNavigation = false }: CollectionExampleProps): ReactNode {
  const [view, setView] = useState<'projects' | 'archive'>('projects');

  const read: PageRead<ReadonlyArray<RecordRow>> =
    state === 'failed'
      ? { status: 'failed', message: 'Projects unavailable', resourceKey: `projects:${view}` }
      : state === 'pending'
        ? { status: 'pending', resourceKey: `projects:${view}` }
        : { status: 'ready', data: records, resourceKey: `projects:${view}` };

  return (
    <CollectionPage<ReadonlyArray<RecordRow>, 'projects' | 'archive'>
      title="Projects"
      read={read}
      errorTitle="Projects unavailable"
      body={
        hasNavigation
          ? {
              kind: 'route-tabs',
              label: 'Project views',
              selectedId: view,
              onNavigate: setView,
              tabs: [
                { id: 'projects', label: 'Projects', href: '#projects' },
                { id: 'archive', label: 'Archive', href: '#archive' },
              ],
              body: { kind: 'single', surface: projectsSurface },
            }
          : { kind: 'single', surface: projectsSurface }
      }
    />
  );
}

const meta = { title: 'Collections/Interactions', render: () => <CollectionExample /> } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Collection: Story = {};
export const Navigation: Story = { render: () => <CollectionExample hasNavigation /> };
export const Pending: Story = { render: () => <CollectionExample hasNavigation state="pending" /> };
export const Failed: Story = { render: () => <CollectionExample hasNavigation state="failed" /> };

export const IndependentCollections: Story = {
  render: () => (
    <PageLayout title="Workspace">
      <CollectionSection {...table} title="Projects" read={{ status: 'ready', data: records }} />
      <CollectionSection {...table} title="Related projects" read={{ status: 'ready', data: records }} />
    </PageLayout>
  ),
};

function RetainedSearchExample(): ReactNode {
  const [isRefreshing, setRefreshing] = useState(false);

  const read: PageRead<ReadonlyArray<RecordRow>> = isRefreshing
    ? { status: 'pending', data: records, resourceKey: 'projects:retained' }
    : { status: 'ready', data: records, resourceKey: 'projects:retained' };

  return (
    <CollectionPage<ReadonlyArray<RecordRow>>
      title="Projects"
      read={read}
      actions={[
        {
          kind: 'local',
          label: isRefreshing ? 'Finish update' : 'Simulate update',
          onAction: () => setRefreshing(!isRefreshing),
        },
      ]}
      body={{ kind: 'single', surface: projectsSurface }}
    />
  );
}

export const RetainedSearch: Story = { render: () => <RetainedSearchExample /> };
