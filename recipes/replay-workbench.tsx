import { conversationSurface } from '@mechane-ai/elements/ai';
import type { ConversationSurfaceMessage } from '@mechane-ai/elements/ai';
import { viewportSurface } from '@mechane-ai/elements/content';
import type { TimelineMarker, ViewportFrameState, ViewportSize } from '@mechane-ai/elements/content';
import type { PageRead } from '@mechane-ai/elements/feedback';
import { WorkbenchPage, workbenchSurface } from '@mechane-ai/elements/layout';
import { useState } from 'react';
import type { ReactNode } from 'react';

export type ReplayScore = { readonly blue: number; readonly red: number };

export type ReplayMatch = {
  readonly id: string;
  readonly title: string;
  readonly blueEntrant: string;
  readonly redEntrant: string;
  readonly outcomeLabel: string;
  readonly outcomeTone: 'neutral' | 'positive' | 'warning' | 'negative';
  readonly stageState: ViewportFrameState;
  readonly maxTick: number;
  readonly markers?: ReadonlyArray<TimelineMarker> | undefined;
  readonly scoreAt: (tick: number) => ReplayScore;
  readonly messagesUpTo: (tick: number) => ReadonlyArray<ConversationSurfaceMessage>;
};

export type ReplayWorkbenchProps = {
  readonly read: PageRead<ReplayMatch>;
  readonly runHref: string;
  readonly onBack?: () => void;
  readonly renderStage: (match: ReplayMatch, tick: number, viewport: ViewportSize) => ReactNode;
};

const PLAYBACK_SPEEDS = [0.5, 1, 2, 4] as const;

/**
 * Full-height match replay workbench built with `WorkbenchPage` + `workbenchSurface` pairing a measured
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
      title={(match) => match.title}
      read={read}
      errorTitle="Could not load replay"
      status={(match) => ({ label: match.outcomeLabel, tone: match.outcomeTone })}
      actions={(match) => [{ kind: 'copy', label: 'Copy match ID', value: match.id }]}
      body={{
        kind: 'single',
        surface: workbenchSurface<ReplayMatch>({
          surface: viewportSurface<ReplayMatch>({
            label: 'Match replay',
            aspectRatio: 'fill',
            state: (match) => match.stageState,
            render: (match, viewport) => renderStage(match, tick, viewport),
            playback: (match) => ({
              position: Math.min(tick, match.maxTick),
              range: [0, match.maxTick],
              step: 1,
              isPlaying,
              readout: `Tick ${Math.min(tick, match.maxTick)} / ${match.maxTick}`,
              ...(match.markers !== undefined && { markers: match.markers }),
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
              { label: 'Blue', value: (match) => match.blueEntrant },
              { label: 'Red', value: (match) => match.redEntrant },
              { label: 'Blue score', value: (match) => match.scoreAt(Math.min(tick, match.maxTick)).blue },
              { label: 'Red score', value: (match) => match.scoreAt(Math.min(tick, match.maxTick)).red },
            ],
          }),
          inspector: {
            label: 'Transcript',
            backLabel: 'Close',
            body: {
              kind: 'single',
              surface: conversationSurface<ReplayMatch>({
                label: 'Match transcript',
                data: (match) => match.messagesUpTo(Math.min(tick, match.maxTick)),
                emptyTitle: 'No messages yet',
                emptyMessage: 'Messages appear as agents act during the match.',
              }),
            },
          },
        }),
      }}
    />
  );
}
