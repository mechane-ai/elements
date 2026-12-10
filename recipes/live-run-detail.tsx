import { collectionSurface, detailItems, detailsSurface, tableColumns } from '@mechane-ai/elements/collections';
import type { DataTableColumn } from '@mechane-ai/elements/collections';
import type { JsonValue } from '@mechane-ai/elements/content';
import { useReadAll } from '@mechane-ai/elements/feedback';
import type { ReadState } from '@mechane-ai/elements/feedback';
import { RecordPage } from '@mechane-ai/elements/layout';
import type { PageActions } from '@mechane-ai/elements/layout';

export type ArenaRunState = 'queued' | 'running' | 'completed' | 'failed';
export type ArenaMatchState = 'pending' | 'running' | 'completed' | 'failed';

export type ArenaRun = {
  readonly id: string;
  readonly name: string;
  readonly arena: string;
  readonly state: ArenaRunState;
  readonly completedMatches: number;
  readonly totalMatches: number;
  readonly entrantCount: number;
  readonly elapsedMs: number | null;
  readonly costUsd: number;
  readonly startedAtMs: number;
  readonly failureMessage: string | null;
  readonly rawPayload: JsonValue;
};

export type ArenaMatch = {
  readonly id: string;
  readonly blueEntrant: string;
  readonly redEntrant: string;
  readonly state: ArenaMatchState;
  readonly completedTurns: number | null;
  readonly totalTurns: number | null;
  readonly winner: string | null;
  readonly durationMs: number | null;
  /** `null` while the match is still pending and no replay exists yet. */
  readonly replayHref: string | null;
};

type RunBundle = { readonly run: ArenaRun; readonly matches: ReadonlyArray<ArenaMatch> };

export type LiveRunDetailProps = {
  readonly runId: string;
  readonly runRead: ReadState<ArenaRun>;
  readonly matchesRead: ReadState<ReadonlyArray<ArenaMatch>>;
  readonly runsHref: string;
  readonly onBack?: () => void;
  readonly onNavigate?: (href: string) => void;
  readonly onCancelRun?: () => Promise<void>;
};

function runStatusLabel(state: ArenaRunState): string {
  switch (state) {
    case 'queued':
      return 'Queued';
    case 'running':
      return 'Running';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
  }
}

function runStatusTone(state: ArenaRunState): 'neutral' | 'positive' | 'warning' | 'negative' {
  switch (state) {
    case 'queued':
      return 'neutral';
    case 'running':
      return 'warning';
    case 'completed':
      return 'positive';
    case 'failed':
      return 'negative';
  }
}

function matchStatusLabel(state: ArenaMatchState): string {
  switch (state) {
    case 'pending':
      return 'Pending';
    case 'running':
      return 'Live';
    case 'completed':
      return 'Finished';
    case 'failed':
      return 'Failed';
  }
}

function matchStatusTone(state: ArenaMatchState): 'neutral' | 'positive' | 'warning' | 'negative' {
  switch (state) {
    case 'pending':
      return 'neutral';
    case 'running':
      return 'warning';
    case 'completed':
      return 'positive';
    case 'failed':
      return 'negative';
  }
}

const matchColumns = [
  tableColumns.primary<ArenaMatch>({
    id: 'matchup',
    label: 'Matchup',
    text: (match) => `${match.blueEntrant} vs ${match.redEntrant}`,
  }),
  tableColumns.status<ArenaMatch>({
    id: 'state',
    label: 'State',
    value: (match) => matchStatusLabel(match.state),
    tone: (match) => matchStatusTone(match.state),
  }),
  tableColumns.progress<ArenaMatch>({
    id: 'progress',
    label: 'Turns',
    completed: (match) => match.completedTurns,
    total: (match) => match.totalTurns,
  }),
  tableColumns.text<ArenaMatch>({ id: 'winner', label: 'Winner', text: (match) => match.winner, fallback: '—' }),
  tableColumns.duration<ArenaMatch>({ id: 'duration', label: 'Duration', ms: (match) => match.durationMs }),
] satisfies ReadonlyArray<DataTableColumn<ArenaMatch>>;

/**
 * Inspect a live tournament run in `RecordPage` using atomic `useReadAll`, body-level domain status and inline facts,
 * a `detailsSurface` properties rail with a collapsed-by-default `rawPayload` viewer, and a `collectionSurface` of
 * matches with `tableColumns.progress` and nullable replay row navigation (pending rows stay non-interactive).
 */
export function LiveRunDetail({
  runId,
  runRead,
  matchesRead,
  runsHref,
  onBack,
  onNavigate,
  onCancelRun,
}: LiveRunDetailProps) {
  const pageRead = useReadAll({ resourceKey: runId, reads: { run: runRead, matches: matchesRead } });

  function resolveActions({ run }: RunBundle): PageActions {
    const copyId = { kind: 'copy', label: 'Copy run ID', value: run.id } as const;

    if (run.state === 'running' && onCancelRun !== undefined) {
      return [
        copyId,
        {
          kind: 'mutate',
          label: 'Cancel run',
          consequence: 'destructive',
          confirm: {
            title: `Cancel ${run.name}?`,
            description: 'Pending matches will be aborted and will not produce replays.',
            confirmLabel: 'Cancel run',
            tone: 'negative',
          },
          onRun: onCancelRun,
          successToast: 'Run cancelled.',
        },
      ];
    }

    return [copyId];
  }

  return (
    <RecordPage
      back={{ label: 'Runs', href: runsHref, ...(onBack !== undefined && { onBack }) }}
      title={({ run }) => run.name}
      read={pageRead}
      errorTitle="Could not load run"
      status={({ run }) => ({ label: runStatusLabel(run.state), tone: runStatusTone(run.state) })}
      alert={({ run }) =>
        run.failureMessage !== null ? { tone: 'negative', title: 'Run failed', message: run.failureMessage } : null
      }
      actions={resolveActions}
      body={{
        kind: 'single',
        facts: [
          { label: 'Arena', value: ({ run }) => run.arena },
          { label: 'Matches', value: ({ run }) => `${run.completedMatches} / ${run.totalMatches}` },
          { label: 'Entrants', value: ({ run }) => run.entrantCount },
          { label: 'Cost', value: ({ run }) => `$${run.costUsd.toFixed(2)}` },
        ],
        properties: detailsSurface<RunBundle>({
          fields: ({ run }) => [
            detailItems.copyId('Run ID', run.id),
            detailItems.status('State', runStatusLabel(run.state), runStatusTone(run.state)),
            detailItems.ratio('Completed', run.completedMatches, run.totalMatches),
            detailItems.duration('Elapsed', run.elapsedMs),
            detailItems.currency('Cost', { usd: run.costUsd }),
            detailItems.timestamp('Started', run.startedAtMs),
          ],
          rawPayload: ({ run }) => run.rawPayload,
          rawPayloadLabel: 'Run payload',
        }),
        surface: collectionSurface<ArenaMatch, RunBundle>({
          caption: 'Matches',
          data: ({ matches }) => matches,
          columns: matchColumns,
          getRowId: (match) => match.id,
          query: {
            mode: 'local',
            search: (match) => `${match.blueEntrant} ${match.redEntrant}`,
            filters: [{ id: 'state', label: 'State', value: (match) => matchStatusLabel(match.state) }],
          },
          rowAction: {
            kind: 'navigation',
            href: (match) => match.replayHref,
            label: (match) => `Open replay for ${match.blueEntrant} vs ${match.redEntrant}`,
            ...(onNavigate !== undefined && {
              onNavigate: (_match, href) => {
                onNavigate(href);
              },
            }),
          },
          emptyTitle: 'No matches scheduled yet.',
          filteredEmptyTitle: 'No matches match these filters.',
        }),
      }}
    />
  );
}
