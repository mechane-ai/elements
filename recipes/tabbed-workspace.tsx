import { collectionSurface, detailItems, detailsSurface, tableColumns } from '@mechane-ai/elements/collections';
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
 * Build a tabbed workspace with route-backed `WorkspacePage` (`kind: 'route-tabs'`), a `detailsSurface` overview with
 * inline facts and a route link, and a header-searchable `collectionSurface` in the activity route. Keep route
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
        body:
          currentView === 'overview'
            ? {
                kind: 'single',
                facts: [
                  { label: 'Owner', value: owner },
                  { label: 'Events', value: events.length },
                ],
                surface: detailsSurface({
                  fields: [
                    detailItems.text('Summary', summary),
                    detailItems.text('Owner', owner),
                    detailItems.link(
                      'Activity',
                      `${events.length} recorded ${events.length === 1 ? 'event' : 'events'}`,
                      activityHref,
                      onSelectView !== undefined ? () => onSelectView('activity') : undefined,
                    ),
                  ],
                }),
              }
            : {
                kind: 'single',
                surface: collectionSurface<WorkspaceEvent>({
                  caption: 'Activity',
                  data: events,
                  columns: eventColumns,
                  getRowId: (event) => event.id,
                  hideHeaders: true,
                  query: {
                    mode: 'local',
                    search: (event) => event.description,
                    filters: { reason: 'Activity entries are searched by description without categorical fields.' },
                  },
                  rowAction: {
                    kind: 'static',
                    reason: 'Activity entries are single-line events without a separate detail view.',
                  },
                  emptyTitle: 'No activity yet.',
                  filteredEmptyTitle: 'No matching activity.',
                }),
              },
      }}
    />
  );
}
