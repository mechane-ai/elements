import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CollectionPage } from './collection-page.tsx';
import { tableColumns } from './columns.tsx';
import { collectionSurface } from './surfaces.tsx';

const meta = {
  title: 'Collections/Collection Page',
  component: CollectionPage,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Supported. CollectionPage renders a full-width primary list with its search and filter controls in the page title row. Link each record to a full-page RecordPage destination through rowAction={{ href }} so users can copy the URL, open another tab, and return to their place; do not open a right-edge drawer or pop-out inspector over a collection.',
      },
    },
  },
} satisfies Meta;

export default meta;

type StudyRecord = { readonly id: string; readonly name: string; readonly status: string };

const records: ReadonlyArray<StudyRecord> = [
  { id: 'calibration', name: 'Calibration', status: 'Active' },
  { id: 'replication', name: 'Replication', status: 'Complete' },
];

const studiesSurface = collectionSurface<StudyRecord>({
  data: records,
  getRowId: (record) => record.id,
  rowAction: { href: (record) => `#studies/${record.id}`, label: (record) => `Open ${record.name}` },
  columns: [
    tableColumns.primary<StudyRecord>({ id: 'name', label: 'Study', text: (record) => record.name }),
    tableColumns.status<StudyRecord>({
      id: 'status',
      label: 'Status',
      value: (record) => record.status,
      tone: (record) => (record.status === 'Complete' ? 'positive' : 'neutral'),
    }),
  ],
  query: {
    mode: 'local',
    search: (record) => record.name,
    filters: [{ id: 'status', label: 'Status', value: (record) => record.status }],
  },
  emptyTitle: 'No studies.',
});

export const WithRouteNavigation: StoryObj = {
  render: () => (
    <CollectionPage<void, 'list' | 'activity'>
      title="Studies"
      body={{
        kind: 'route-tabs',
        label: 'Study views',
        selectedId: 'list',
        tabs: [
          { id: 'list', href: '#list', label: 'List' },
          { id: 'activity', href: '#activity', label: 'Activity' },
        ],
        body: { kind: 'single', surface: studiesSurface },
      }}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('link', { name: 'Activity' })).toBeVisible();

    const find = canvas.getByRole('button', { name: 'Find in view' });

    await userEvent.click(canvas.getByRole('button', { name: 'Filter by status' }));
    await userEvent.keyboard('{Control>}f{/Control}');
    await expect(find).toHaveAttribute('aria-expanded', 'false');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(find);
    await userEvent.type(canvas.getByRole('searchbox'), 'cal');
    await expect(canvas.getByText('Calibration')).toBeVisible();
    await expect(canvas.queryByText('Replication')).not.toBeInTheDocument();
  },
};
