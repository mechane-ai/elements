import { matrixSurface } from '@mechane-ai/elements/charts';
import type { MatrixData } from '@mechane-ai/elements/charts/matrix';
import type { FreshnessState, PageRead } from '@mechane-ai/elements/feedback';
import { WorkspacePage } from '@mechane-ai/elements/layout';

export type MatchupMatrixSnapshot = {
  readonly arenaName: string;
  readonly entrantCount: number;
  readonly scoredPairs: number;
  readonly totalMatches: number;
  readonly matrix: MatrixData;
};

export type MatchupMatrixProps = {
  readonly read: PageRead<MatchupMatrixSnapshot>;
  readonly pairHref: (rowEntrantId: string, columnEntrantId: string) => string;
  readonly entrantHref?: (entrantId: string) => string;
  readonly onNavigate?: (href: string) => void;
  readonly freshness?: FreshnessState | undefined;
};

const winRateFormat = { style: 'percent', maximumFractionDigits: 0 } as const;

/**
 * Display head-to-head entrant win rates in `WorkspacePage` + `matrixSurface` with automatic cell value legibility
 * (`cellValues="auto"`), direct cell navigation to the pair breakdown route (with masked/missing cells staying
 * non-interactive), and optional axis navigation to individual entrants.
 */
export function MatchupMatrix({ read, pairHref, entrantHref, onNavigate, freshness }: MatchupMatrixProps) {
  return (
    <WorkspacePage
      title={(snapshot) => `${snapshot.arenaName} matchups`}
      read={read}
      {...(freshness !== undefined && { freshness })}
      errorTitle="Could not load matchup matrix"
      body={{
        kind: 'single',
        facts: [
          { label: 'Entrants', value: (snapshot) => snapshot.entrantCount },
          { label: 'Scored pairs', value: (snapshot) => snapshot.scoredPairs },
          { label: 'Matches', value: (snapshot) => snapshot.totalMatches.toLocaleString('en-US') },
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
          ...(entrantHref !== undefined && {
            rowAction: {
              kind: 'navigation',
              href: (entrant) => entrantHref(entrant.id),
              label: (entrant) => `Open ${entrant.label}`,
              ...(onNavigate !== undefined && {
                onNavigate: (_entrant, href) => {
                  onNavigate(href);
                },
              }),
            },
            columnAction: {
              kind: 'navigation',
              href: (entrant) => entrantHref(entrant.id),
              label: (entrant) => `Open ${entrant.label}`,
              ...(onNavigate !== undefined && {
                onNavigate: (_entrant, href) => {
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
