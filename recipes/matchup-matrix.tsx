import { matrixSurface } from '@mechane-ai/elements/charts';
import type { MatrixData } from '@mechane-ai/elements/charts/matrix';
import type { FreshnessState, PageRead } from '@mechane-ai/elements/feedback';
import { WorkspacePage } from '@mechane-ai/elements/layout';

export type MatchupMatrixSnapshot = {
  readonly suiteName: string;
  readonly agentCount: number;
  readonly scoredPairs: number;
  readonly totalMatchups: number;
  readonly matrix: MatrixData;
};

export type MatchupMatrixProps = {
  readonly read: PageRead<MatchupMatrixSnapshot>;
  readonly pairHref: (rowAgentId: string, columnAgentId: string) => string;
  readonly agentHref?: (agentId: string) => string;
  readonly onNavigate?: (href: string) => void;
  readonly freshness?: FreshnessState | undefined;
};

const winRateFormat = { style: 'percent', maximumFractionDigits: 0 } as const;

/**
 * Display head-to-head agent win rates in `WorkspacePage` + `matrixSurface` with automatic cell value legibility
 * (`cellValues="auto"`), direct cell navigation to the pair breakdown route (with masked/missing cells staying
 * non-interactive), and optional axis navigation to individual agents.
 */
export function MatchupMatrix({ read, pairHref, agentHref, onNavigate, freshness }: MatchupMatrixProps) {
  return (
    <WorkspacePage
      title={(snapshot) => `${snapshot.suiteName} matchups`}
      read={read}
      {...(freshness !== undefined && { freshness })}
      errorTitle="Could not load matchup matrix"
      body={{
        kind: 'single',
        facts: [
          { label: 'Agents', value: (snapshot) => snapshot.agentCount },
          { label: 'Scored pairs', value: (snapshot) => snapshot.scoredPairs },
          { label: 'Matchups', value: (snapshot) => snapshot.totalMatchups.toLocaleString('en-US') },
        ],
        surface: matrixSurface<MatchupMatrixSnapshot>({
          title: 'Head-to-head win rate',
          data: (snapshot) => snapshot.matrix,
          domain: [0, 1],
          palette: 'sequential',
          valueLabel: 'Row win rate',
          valueFormat: winRateFormat,
          cellValues: 'auto',
          cellAction: {
            kind: 'navigation',
            href: ({ row, column, cell }) => (cell?.kind === 'value' ? pairHref(row.id, column.id) : null),
            label: ({ row, column, valueText }) => `${row.label} vs ${column.label}: ${valueText}`,
            ...(onNavigate !== undefined && {
              onNavigate: (_context, href) => {
                onNavigate(href);
              },
            }),
          },
          ...(agentHref !== undefined && {
            rowAction: {
              kind: 'navigation',
              href: (agent) => agentHref(agent.id),
              label: (agent) => `Open ${agent.label}`,
              ...(onNavigate !== undefined && {
                onNavigate: (_agent, href) => {
                  onNavigate(href);
                },
              }),
            },
            columnAction: {
              kind: 'navigation',
              href: (agent) => agentHref(agent.id),
              label: (agent) => `Open ${agent.label}`,
              ...(onNavigate !== undefined && {
                onNavigate: (_agent, href) => {
                  onNavigate(href);
                },
              }),
            },
          }),
        }),
      }}
    />
  );
}
