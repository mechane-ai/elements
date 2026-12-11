import { collectionSurface, detailItems, detailsSurface, tableColumns } from '@mechane-ai/elements/collections';
import type { DataTableColumn } from '@mechane-ai/elements/collections';
import type { JsonValue } from '@mechane-ai/elements/content';
import { useReadAll } from '@mechane-ai/elements/feedback';
import type { ReadState } from '@mechane-ai/elements/feedback';
import { RecordPage } from '@mechane-ai/elements/layout';
import type { PageActions } from '@mechane-ai/elements/layout';

export type EvalRunState = 'queued' | 'running' | 'completed' | 'failed';
export type MatchupState = 'pending' | 'running' | 'completed' | 'failed';

export type EvalRun = {
  readonly id: string;
  readonly name: string;
  readonly suiteName: string;
  readonly state: EvalRunState;
  readonly completedMatchups: number;
  readonly totalMatchups: number;
  readonly agentCount: number;
  readonly elapsedMs: number | null;
  readonly costUsd: number;
  readonly startedAtMs: number;
  readonly failureMessage: string | null;
  readonly rawPayload: JsonValue;
};

export type Matchup = {
  readonly id: string;
  readonly agentA: string;
  readonly agentB: string;
  readonly state: MatchupState;
  readonly completedTurns: number | null;
  readonly totalTurns: number | null;
  readonly winner: string | null;
  readonly durationMs: number | null;
  /** `null` while the matchup is still pending and no replay exists yet. */
  readonly replayHref: string | null;
};

type RunBundle = { readonly run: EvalRun; readonly matchups: ReadonlyArray<Matchup> };

export type LiveRunDetailProps = {
  readonly runId: string;
  readonly runRead: ReadState<EvalRun>;
  readonly matchupsRead: ReadState<ReadonlyArray<Matchup>>;
  readonly runsHref: string;
  readonly onBack?: () => void;
  readonly onNavigate?: (href: string) => void;
  readonly onCancelRun?: () => Promise<void>;
};

function runStatusLabel(state: EvalRunState): string {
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

function runStatusTone(state: EvalRunState): 'neutral' | 'positive' | 'warning' | 'negative' {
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

function matchupStatusLabel(state: MatchupState): string {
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

function matchupStatusTone(state: MatchupState): 'neutral' | 'positive' | 'warning' | 'negative' {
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

const matchupColumns = [
  tableColumns.primary<Matchup>({
    id: 'matchup',
    label: 'Matchup',
    text: (matchup) => `${matchup.agentA} vs ${matchup.agentB}`,
  }),
  tableColumns.status<Matchup>({
    id: 'state',
    label: 'State',
    value: (matchup) => matchupStatusLabel(matchup.state),
    tone: (matchup) => matchupStatusTone(matchup.state),
  }),
  tableColumns.progress<Matchup>({
    id: 'progress',
    label: 'Turns',
    completed: (matchup) => matchup.completedTurns,
    total: (matchup) => matchup.totalTurns,
  }),
  tableColumns.text<Matchup>({ id: 'winner', label: 'Winner', text: (matchup) => matchup.winner, fallback: '—' }),
  tableColumns.duration<Matchup>({ id: 'duration', label: 'Duration', ms: (matchup) => matchup.durationMs }),
] satisfies ReadonlyArray<DataTableColumn<Matchup>>;

/**
 * Inspect a live agent evaluation run in `RecordPage` using atomic `useReadAll`, body-level domain status and inline
 * facts, a `detailsSurface` properties rail with a collapsed-by-default `rawPayload` viewer, and a `collectionSurface`
 * of matchups with `tableColumns.progress` and nullable replay row navigation (pending rows stay non-interactive).
 */
export function LiveRunDetail({
  runId,
  runRead,
  matchupsRead,
  runsHref,
  onBack,
  onNavigate,
  onCancelRun,
}: LiveRunDetailProps) {
  const pageRead = useReadAll({ resourceKey: runId, reads: { run: runRead, matchups: matchupsRead } });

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
            description: 'Pending matchups will be aborted and will not produce replays.',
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
          { label: 'Suite', value: ({ run }) => run.suiteName },
          { label: 'Matchups', value: ({ run }) => `${run.completedMatchups} / ${run.totalMatchups}` },
          { label: 'Agents', value: ({ run }) => run.agentCount },
          { label: 'Cost', value: ({ run }) => `$${run.costUsd.toFixed(2)}` },
        ],
        properties: detailsSurface<RunBundle>({
          fields: ({ run }) => [
            detailItems.copyId('Run ID', run.id),
            detailItems.status('State', runStatusLabel(run.state), runStatusTone(run.state)),
            detailItems.ratio('Completed', run.completedMatchups, run.totalMatchups),
            detailItems.duration('Elapsed', run.elapsedMs),
            detailItems.currency('Cost', { usd: run.costUsd }),
            detailItems.timestamp('Started', run.startedAtMs),
          ],
          rawPayload: ({ run }) => run.rawPayload,
          rawPayloadLabel: 'Run payload',
        }),
        surface: collectionSurface<Matchup, RunBundle>({
          caption: 'Matchups',
          data: ({ matchups }) => matchups,
          columns: matchupColumns,
          getRowId: (matchup) => matchup.id,
          query: {
            mode: 'local',
            search: (matchup) => `${matchup.agentA} ${matchup.agentB}`,
            filters: [{ id: 'state', label: 'State', value: (matchup) => matchupStatusLabel(matchup.state) }],
          },
          rowAction: {
            kind: 'navigation',
            href: (matchup) => matchup.replayHref,
            label: (matchup) => `Open replay for ${matchup.agentA} vs ${matchup.agentB}`,
            ...(onNavigate !== undefined && {
              onNavigate: (_matchup, href) => {
                onNavigate(href);
              },
            }),
          },
          emptyTitle: 'No matchups scheduled yet.',
          filteredEmptyTitle: 'No matchups match these filters.',
        }),
      }}
    />
  );
}
