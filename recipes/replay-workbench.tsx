import { conversationSurface } from '@mechane-ai/elements/ai';
import type { ConversationSurfaceMessage } from '@mechane-ai/elements/ai';
import { viewportSurface } from '@mechane-ai/elements/content';
import type { TimelineMarker, ViewportFrameState, ViewportSize } from '@mechane-ai/elements/content';
import type { PageRead } from '@mechane-ai/elements/feedback';
import { WorkbenchPage, workbenchSurface } from '@mechane-ai/elements/layout';
import { useState } from 'react';
import type { ReactNode } from 'react';

export type ReplayScore = { readonly agentA: number; readonly agentB: number };

export type ReplayMatchup = {
  readonly id: string;
  readonly title: string;
  readonly agentA: string;
  readonly agentB: string;
  readonly outcomeLabel: string;
  readonly outcomeTone: 'neutral' | 'positive' | 'warning' | 'negative';
  readonly stageState: ViewportFrameState;
  readonly maxTick: number;
  readonly markers?: ReadonlyArray<TimelineMarker> | undefined;
  readonly scoreAt: (tick: number) => ReplayScore;
  readonly messagesUpTo: (tick: number) => ReadonlyArray<ConversationSurfaceMessage>;
};

export type ReplayWorkbenchProps = {
  readonly read: PageRead<ReplayMatchup>;
  readonly runHref: string;
  readonly onBack?: () => void;
  readonly renderStage: (matchup: ReplayMatchup, tick: number, viewport: ViewportSize) => ReactNode;
};

const PLAYBACK_SPEEDS = [0.5, 1, 2, 4] as const;

/**
 * Full-height matchup replay workbench built with `WorkbenchPage` + `workbenchSurface` pairing a measured
 * `viewportSurface` (with integrated timeline scrubber, playback controls, and live score facts) alongside a
 * default-closed `conversationSurface` transcript inspector rail.
 */
export function ReplayWorkbench({ read, runHref, onBack, renderStage }: ReplayWorkbenchProps) {
  const [tick, setTick] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  return (
    <WorkbenchPage
      back={{ label: 'Run', href: runHref, ...(onBack !== undefined && { onBack }) }}
      title={(matchup) => matchup.title}
      read={read}
      errorTitle="Could not load replay"
      status={(matchup) => ({ label: matchup.outcomeLabel, tone: matchup.outcomeTone })}
      actions={(matchup) => [{ kind: 'copy', label: 'Copy matchup ID', value: matchup.id }]}
      body={{
        kind: 'single',
        surface: workbenchSurface<ReplayMatchup>({
          surface: viewportSurface<ReplayMatchup>({
            label: 'Matchup replay',
            aspectRatio: 'fill',
            state: (matchup) => matchup.stageState,
            render: (matchup, viewport) => renderStage(matchup, tick, viewport),
            playback: (matchup) => ({
              position: Math.min(tick, matchup.maxTick),
              range: [0, matchup.maxTick],
              step: 1,
              isPlaying,
              readout: `Tick ${Math.min(tick, matchup.maxTick)} / ${matchup.maxTick}`,
              ...(matchup.markers !== undefined && { markers: matchup.markers }),
              onSeek: (next) => {
                setTick(next);
              },
              onPlayingChange: (next) => {
                setIsPlaying(next);
              },
              speed: {
                value: speed,
                options: PLAYBACK_SPEEDS,
                onChange: (next) => {
                  setSpeed(next);
                },
              },
            }),
            facts: [
              { label: 'Agent A', value: (matchup) => matchup.agentA },
              { label: 'Agent B', value: (matchup) => matchup.agentB },
              { label: 'Agent A score', value: (matchup) => matchup.scoreAt(Math.min(tick, matchup.maxTick)).agentA },
              { label: 'Agent B score', value: (matchup) => matchup.scoreAt(Math.min(tick, matchup.maxTick)).agentB },
            ],
          }),
          inspector: {
            label: 'Transcript',
            backLabel: 'Close',
            body: {
              kind: 'single',
              surface: conversationSurface<ReplayMatchup>({
                label: 'Matchup transcript',
                data: (matchup) => matchup.messagesUpTo(Math.min(tick, matchup.maxTick)),
                emptyTitle: 'No messages yet',
                emptyMessage: 'Messages appear as agents act during the matchup.',
              }),
            },
          },
        }),
      }}
    />
  );
}
