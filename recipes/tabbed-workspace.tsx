import { LinkCard, Stack } from '@mechane-ai/elements';
import { CollectionSection, Details, detailItems, tableColumns } from '@mechane-ai/elements/collections';
import type { DataTableColumn } from '@mechane-ai/elements/collections';
import { WorkspacePage } from '@mechane-ai/elements/layout';

type WorkspaceView = 'overview' | 'activity';
type WorkspaceEvent = { readonly id: string; readonly description: string };

type WorkspaceProps = {
  readonly project: string;
  readonly summary: string;
  readonly owner: string;
  readonly events: ReadonlyArray<WorkspaceEvent>;
  readonly overviewHref: string;
  readonly activityHref: string;
  readonly currentView: WorkspaceView;
  readonly onSelectView?: (view: WorkspaceView) => void;
};

const eventColumns = [
  tableColumns.primary<WorkspaceEvent>({ id: 'description', label: 'Activity', text: (event) => event.description }),
] satisfies ReadonlyArray<DataTableColumn<WorkspaceEvent>>;

/**
 * Build a tabbed workspace with route-backed `WorkspacePage` (`kind: 'route-tabs'`), a reading-width details overview
 * with a `LinkCard` destination, and a header-searchable `CollectionSection` in the activity route. Keep route
 * selection in the router.
 */
export function TabbedWorkspace({
  project,
  summary,
  owner,
  events,
  overviewHref,
  activityHref,
  currentView,
  onSelectView,
}: WorkspaceProps) {
  const outlet =
    currentView === 'overview' ? (
      <Stack>
        <Details items={[detailItems.text('Summary', summary), detailItems.text('Owner', owner)]} />
        <LinkCard
          title="Activity"
          description={`${events.length} recorded ${events.length === 1 ? 'event' : 'events'}`}
          href={activityHref}
          {...(onSelectView !== undefined && { onNavigate: () => onSelectView('activity') })}
        />
      </Stack>
    ) : (
      <CollectionSection
        caption="Activity"
        read={{ status: 'ready', data: events }}
        columns={eventColumns}
        getRowId={(event) => event.id}
        hideHeaders
        query={{
          mode: 'local',
          search: (event) => event.description,
          filters: { reason: 'Activity entries are searched by description without categorical fields.' },
        }}
        rowAction={{
          mode: 'static',
          reason: 'Activity entries are single-line events without a separate detail view.',
        }}
        empty="No activity yet."
        filteredEmpty="No matching activity."
      />
    );

  return (
    <WorkspacePage
      title={project}
      body={{
        kind: 'route-tabs',
        label: 'Project views',
        selectedId: currentView,
        ...(onSelectView !== undefined && { onNavigate: onSelectView }),
        tabs: [
          { id: 'overview', label: 'Overview', href: overviewHref },
          { id: 'activity', label: 'Activity', href: activityHref },
        ],
        bleed: currentView === 'overview' ? 'reading' : 'full',
        outlet,
      }}
    />
  );
}
