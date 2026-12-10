import { chartSurface } from '@mechane-ai/elements/charts';
import { collectionSurface, detailItems, detailsSurface, tableColumns } from '@mechane-ai/elements/collections';
import type { FreshnessState } from '@mechane-ai/elements/feedback';
import { RecordPage, WorkspacePage } from '@mechane-ai/elements/layout';

export type ReportDay = {
  readonly date: string;
  readonly runs: number;
  readonly failed: number;
  readonly queueSeconds: number | null;
  readonly executionSeconds: number | null;
};

type ReportProps = {
  readonly days: ReadonlyArray<ReportDay>;
  readonly selectedDay?: ReportDay;
  readonly dayHref: (day: ReportDay) => string;
  readonly reportHref: string;
  readonly freshness?: FreshnessState | undefined;
};

function duration(value: number | null): string {
  return value === null ? 'Not measured' : `${value} s`;
}

const columns = [
  tableColumns.primary<ReportDay>({ id: 'date', label: 'Day (UTC)', text: (day) => day.date }),
  tableColumns.number<ReportDay>({ id: 'runs', label: 'Runs', value: (day) => day.runs }),
  tableColumns.number<ReportDay>({ id: 'failed', label: 'Failed', value: (day) => day.failed }),
  tableColumns.metric<ReportDay>({
    id: 'queue',
    label: 'Median queue',
    value: (day) => duration(day.queueSeconds),
    sortValue: (day) => day.queueSeconds,
  }),
  tableColumns.metric<ReportDay>({
    id: 'execution',
    label: 'Median execution',
    value: (day) => duration(day.executionSeconds),
    sortValue: (day) => day.executionSeconds,
  }),
];

const measures = [
  { id: 'queueSeconds', title: 'Time in queue', tone: 'series1' },
  { id: 'executionSeconds', title: 'Execution time', tone: 'series2' },
] as const;

const seconds = { style: 'unit', unit: 'second', maximumFractionDigits: 1 } as const;
const formatDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const defaultFreshness: FreshnessState = { state: 'live' };

/**
 * Build a workspace dashboard with tabbed `chartSurface` and `collectionSurface` views, inline facts, live Freshness,
 * and a drill-down `RecordPage` with domain status, inline alert, and `detailsSurface`. Missing observations stay
 * unknown.
 */
export function WorkspaceReport({ days, selectedDay, dayHref, reportHref, freshness = defaultFreshness }: ReportProps) {
  if (selectedDay !== undefined) {
    const hasMissingTiming = selectedDay.queueSeconds === null || selectedDay.executionSeconds === null;
    const statusLabel = selectedDay.failed > 0 ? `${selectedDay.failed} failed` : 'All passed';
    const statusTone = selectedDay.failed > 0 ? 'warning' : 'positive';

    return (
      <RecordPage
        back={{ label: 'Deployment timings', href: reportHref }}
        title={selectedDay.date}
        freshness={freshness}
        status={{ label: statusLabel, tone: statusTone }}
        alert={
          hasMissingTiming
            ? {
                tone: 'warning',
                title: 'Timing samples missing',
                message: 'Queue or execution timings were not recorded for this day.',
                action: { kind: 'navigation', label: 'All days', href: reportHref },
              }
            : null
        }
        body={{
          kind: 'single',
          facts: [
            { label: 'Completed runs', value: selectedDay.runs },
            { label: 'Failed runs', value: selectedDay.failed },
            { label: 'Median queue', value: duration(selectedDay.queueSeconds) },
            { label: 'Median execution', value: duration(selectedDay.executionSeconds) },
          ],
          surface: detailsSurface({
            fields: [
              detailItems.status('Status', statusLabel, statusTone),
              detailItems.text('Completed runs', selectedDay.runs),
              detailItems.text('Failed runs', selectedDay.failed),
              detailItems.text('Median queue', duration(selectedDay.queueSeconds)),
              detailItems.text('Median execution', duration(selectedDay.executionSeconds)),
            ],
          }),
        }}
      />
    );
  }

  const totalRuns = days.reduce((sum, day) => sum + day.runs, 0);
  const totalFailed = days.reduce((sum, day) => sum + day.failed, 0);
  const series = measures.map(({ id, title, tone }) => ({
    id,
    label: title,
    tone,
    points: days.map((day) => ({ timestamp: Date.parse(`${day.date}T00:00:00Z`), value: day[id] })),
  }));

  return (
    <WorkspacePage
      title="Deployment timings"
      freshness={freshness}
      body={{
        kind: 'tabs',
        label: 'Deployment views',
        tabs: [
          {
            id: 'overview',
            label: 'Overview',
            body: {
              kind: 'single',
              facts: [
                { label: 'Completed runs', value: totalRuns.toLocaleString('en-US') },
                { label: 'Failed runs', value: totalFailed.toLocaleString('en-US') },
              ],
              surface: chartSurface({
                chart: 'line',
                title: 'Deployment timings',
                props: {
                  series,
                  timestampUnit: 'milliseconds',
                  timeFormat: (time) => formatDate.format(time),
                  valueFormat: seconds,
                  valueLabel: 'Duration (s)',
                  height: 'compact',
                  locale: 'en-US',
                },
              }),
            },
          },
          {
            id: 'timings',
            label: 'Daily timings',
            body: {
              kind: 'single',
              surface: collectionSurface<ReportDay>({
                caption: 'Daily timings',
                data: days,
                columns,
                getRowId: (day) => day.date,
                query: {
                  mode: 'local',
                  search: (day) => day.date,
                  filters: [
                    {
                      id: 'timing',
                      label: 'Timing samples',
                      value: (day) => (day.queueSeconds === null ? 'Missing' : 'Measured'),
                    },
                  ],
                },
                emptyTitle: 'No deployments in this workspace.',
                filteredEmptyTitle: 'No days match this search.',
                rowAction: { kind: 'navigation', href: dayHref, label: (day) => `Open timings for ${day.date}` },
              }),
            },
          },
        ],
      }}
    />
  );
}
