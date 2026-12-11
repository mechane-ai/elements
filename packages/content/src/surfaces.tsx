import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Status } from '../../core/src/index.ts';
import type { SyncVoid } from '../../foundations/src/action.ts';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type { Fact, UpToFour, Value } from '../../foundations/src/page-types.ts';
import { createSurface } from '../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../foundations/src/surface-descriptor.ts';
import { colors, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { useScrollTabIndex } from '../../foundations/src/use-scroll-tab-index.ts';
import { hasRenderableNode } from './has-renderable-node.ts';
import { PlaybackBar } from './playback-bar.tsx';
import { TimelineScrubber } from './timeline-scrubber.tsx';
import type { TimelineMarker } from './timeline-scrubber.tsx';
import { viewerStyles } from './viewer-styles.ts';
import { ViewportFrame } from './viewport-frame.tsx';
import type { ViewportAspectRatio, ViewportFrameState } from './viewport-frame.tsx';

export type ViewportSize = { readonly width: number; readonly height: number; readonly devicePixelRatio: number };

export type ViewportRailWidth = 'sm' | 'md' | 'lg';

export interface ViewportRailSpec {
  readonly label: string;
  readonly header?: ReactNode;
  readonly body: ReactNode;
  readonly footer?: ReactNode;
  readonly width?: ViewportRailWidth | undefined;
}

export type PlaybackBinding = {
  readonly position: number;
  readonly range: readonly [number, number];
  readonly step?: number | undefined;
  readonly isPlaying: boolean;
  readonly readout?: string | undefined;
  readonly markers?: ReadonlyArray<TimelineMarker> | undefined;
  readonly onSeek: (position: number) => SyncVoid;
  readonly onPlayingChange: (playing: boolean) => SyncVoid;
  readonly speed?: {
    readonly value: number;
    readonly options?: ReadonlyArray<number> | undefined;
    readonly onChange: (speed: number) => SyncVoid;
  };
};

export type ViewportSurfaceSpec<Data = void> = {
  readonly label: string;
  readonly aspectRatio?: ViewportAspectRatio | undefined;
  readonly state?: Value<Data, ViewportFrameState> | undefined;
  /**
   * Bounded interactive media viewport renderer (canvas, WebGL, video, isolated iframe, or replay stage).
   * Do not use for general page layouts or calendars — use dedicated domain surfaces (`calendarSurface`, etc.).
   */
  readonly render: (data: Data, viewport: ViewportSize) => ReactNode;
  readonly playback?: Value<Data, PlaybackBinding | null | undefined> | undefined;
  readonly facts?: UpToFour<Fact<Data>> | undefined;
  /**
   * Optional side rail paired beside the viewport stage in a responsive theater layout. Matches the stage height on
   * desktop with a bounded scrollable body and collapses below `1024px`. Return `null` or `undefined` to hide the rail
   * and let the stage span full width.
   */
  readonly rail?: Value<Data, ViewportRailSpec | null | undefined> | undefined;
  /** Optional full-width section rendered cleanly below the stage (and optional rail) without clipping. */
  readonly below?: Value<Data, ReactNode> | undefined;
};

const COMPACT_THEATER = '@media (max-width: 1023px)';

const styles = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 auto',
    gap: spacing.sm,
    minWidth: 0,
    minHeight: 0,
    padding: spacing.md,
  },
  rootFlow: {
    display: 'flex',
    flexDirection: 'column',
    flex: '0 0 auto',
    gap: spacing.md,
    minWidth: 0,
    padding: spacing.md,
  },
  theaterSingle: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: spacing.md,
    alignItems: 'stretch',
    minWidth: 0,
  },
  theaterGridSm: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1fr) 300px', [COMPACT_THEATER]: 'minmax(0, 1fr)' },
    gap: spacing.md,
    alignItems: 'stretch',
    minWidth: 0,
  },
  theaterGridMd: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1fr) 360px', [COMPACT_THEATER]: 'minmax(0, 1fr)' },
    gap: spacing.md,
    alignItems: 'stretch',
    minWidth: 0,
  },
  theaterGridLg: {
    display: 'grid',
    gridTemplateColumns: { default: 'minmax(0, 1fr) 420px', [COMPACT_THEATER]: 'minmax(0, 1fr)' },
    gap: spacing.md,
    alignItems: 'stretch',
    minWidth: 0,
  },
  stageColumn: { display: 'flex', flexDirection: 'column', gap: spacing.sm, minWidth: 0 },
  railTrack: { position: 'relative', minWidth: 0, minHeight: 0 },
  railFrame: {
    position: { default: 'absolute', [COMPACT_THEATER]: 'relative' },
    inset: { default: 0, [COMPACT_THEATER]: 'auto' },
    height: { default: 'auto', [COMPACT_THEATER]: 440 },
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
  },
  railHeader: {
    flexShrink: 0,
    paddingBlock: spacing.sm,
    paddingInline: spacing.md,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    minWidth: 0,
  },
  railBody: { flex: '1 1 auto', minHeight: 0, minWidth: 0, overflowY: 'auto', overscrollBehavior: 'contain' },
  railFooter: {
    flexShrink: 0,
    paddingBlock: spacing.sm,
    paddingInline: spacing.md,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    minWidth: 0,
  },
  below: { display: 'flex', flexDirection: 'column', gap: spacing.md, minWidth: 0, width: '100%', flexShrink: 0 },
  controlsStack: { display: 'flex', flexDirection: 'column', gap: spacing.xs, flexShrink: 0, minWidth: 0 },
  factRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: spacing.lg,
    margin: 0,
    padding: 0,
    minWidth: 0,
  },
  factItem: { display: 'inline-flex', alignItems: 'baseline', gap: spacing.xs },
  factLabel: { fontSize: typography.captionSize, lineHeight: typography.captionLineHeight, color: colors.muted },
  factValue: {
    margin: 0,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.mediumWeight,
    fontVariantNumeric: 'tabular-nums',
    color: colors.ink,
  },
  defaultOverlay: { display: 'flex', alignItems: 'center', justifyContent: 'center' },
});

const theaterGridStyles = {
  sm: styles.theaterGridSm,
  md: styles.theaterGridMd,
  lg: styles.theaterGridLg,
} satisfies Record<ViewportRailWidth, stylex.StyleXStyles>;

function ViewportRailPanel({ rail }: { readonly rail: ViewportRailSpec }): ReactNode {
  const scroll = useScrollTabIndex<HTMLDivElement>();
  const hasHeader = hasRenderableNode(rail.header);
  const hasFooter = hasRenderableNode(rail.footer);

  return (
    <aside aria-label={rail.label} data-mechane-viewport-rail="" {...stylex.props(styles.railTrack)}>
      <div {...stylex.props(styles.railFrame)}>
        {hasHeader && (
          <div data-mechane-viewport-rail-header="" {...stylex.props(styles.railHeader)}>
            {rail.header}
          </div>
        )}
        <div
          ref={scroll.ref}
          tabIndex={scroll.tabIndex}
          data-mechane-viewport-rail-body=""
          {...stylex.props(viewerStyles.scrollRegion, styles.railBody)}
        >
          {rail.body}
        </div>
        {hasFooter && (
          <div data-mechane-viewport-rail-footer="" {...stylex.props(styles.railFooter)}>
            {rail.footer}
          </div>
        )}
      </div>
    </aside>
  );
}

function MeasuredViewportHost<Data>({
  spec,
  data,
  isPlaceholder,
}: {
  readonly spec: ViewportSurfaceSpec<Data>;
  readonly data: Data | undefined;
  readonly isPlaceholder: boolean;
}): ReactNode {
  const hostRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<ViewportSize>(() => ({
    width: 0,
    height: 0,
    devicePixelRatio: typeof globalThis.devicePixelRatio === 'number' ? globalThis.devicePixelRatio : 1,
  }));

  useEffect(() => {
    const node = hostRef.current;

    if (node === null || typeof ResizeObserver === 'undefined') {
      return undefined;
    }

    const update = (): void => {
      const rect = node.getBoundingClientRect();

      setSize({
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        devicePixelRatio: typeof globalThis.devicePixelRatio === 'number' ? globalThis.devicePixelRatio : 1,
      });
    };

    update();
    const observer = new ResizeObserver(update);

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  const state: ViewportFrameState = isPlaceholder
    ? 'pending'
    : spec.state !== undefined
      ? resolveValue(spec.state, data as Data)
      : 'ready';
  const playback = !isPlaceholder && spec.playback !== undefined ? resolveValue(spec.playback, data as Data) : null;
  const resolvedFacts = !isPlaceholder
    ? (spec.facts ?? [])
        .map((fact) => ({ label: fact.label, value: resolveValue(fact.value, data as Data) }))
        .filter((fact) => fact.value !== null && fact.value !== undefined && String(fact.value).trim().length > 0)
    : [];
  const resolvedRail = !isPlaceholder && spec.rail !== undefined ? resolveValue(spec.rail, data as Data) : null;
  const resolvedBelow = !isPlaceholder && spec.below !== undefined ? resolveValue(spec.below, data as Data) : null;

  const hasTheaterSlots = spec.rail !== undefined || spec.below !== undefined;
  const resolvedAspectRatio: ViewportAspectRatio = spec.aspectRatio ?? (hasTheaterSlots ? 'intrinsic' : 'fill');
  const isFlowLayout = resolvedAspectRatio === 'intrinsic' || hasTheaterSlots;
  const hasBelow = hasRenderableNode(resolvedBelow);

  const stageItems = (
    <>
      <ViewportFrame
        label={spec.label}
        aspectRatio={resolvedAspectRatio}
        state={state}
        stageRef={hostRef}
        placeholder={
          state === 'failed' ? (
            <div {...stylex.props(styles.defaultOverlay)}>
              <Status tone="negative">Unable to render {spec.label.toLowerCase()}</Status>
            </div>
          ) : undefined
        }
      >
        {!isPlaceholder ? spec.render(data as Data, size) : null}
      </ViewportFrame>
      {playback !== null && playback !== undefined ? (
        <div {...stylex.props(styles.controlsStack)}>
          <TimelineScrubber
            label={`${spec.label} timeline`}
            value={playback.position}
            min={playback.range[0]}
            max={playback.range[1]}
            {...(playback.step !== undefined && { step: playback.step })}
            {...(playback.markers !== undefined && { markers: playback.markers })}
            onValueChange={(next) => playback.onSeek(next)}
          />
          <PlaybackBar
            label={`${spec.label} playback`}
            isPlaying={playback.isPlaying}
            onPlayingChange={(next) => playback.onPlayingChange(next)}
            onStepBackward={() =>
              playback.onSeek(Math.max(playback.range[0], playback.position - (playback.step ?? 1)))
            }
            onStepForward={() => playback.onSeek(Math.min(playback.range[1], playback.position + (playback.step ?? 1)))}
            {...(playback.readout !== undefined && { readout: playback.readout })}
            {...(playback.speed !== undefined
              ? {
                  speed: playback.speed.value,
                  onSpeedChange: (next: number) => playback.speed?.onChange(next),
                  ...(playback.speed.options !== undefined && { speeds: playback.speed.options }),
                }
              : {})}
          />
        </div>
      ) : null}
      {resolvedFacts.length > 0 ? (
        <dl {...stylex.props(styles.factRow)}>
          {resolvedFacts.map((fact) => (
            <div key={fact.label} {...stylex.props(styles.factItem)}>
              <dt {...stylex.props(styles.factLabel)}>{fact.label}</dt>
              <dd {...stylex.props(styles.factValue)}>{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </>
  );

  if (hasTheaterSlots) {
    const hasRail = resolvedRail !== null && resolvedRail !== undefined;
    const railWidth = resolvedRail?.width ?? 'md';

    return (
      <div
        data-mechane-surface="viewport"
        data-mechane-viewport-surface=""
        {...stylex.props(isFlowLayout ? styles.rootFlow : styles.root)}
      >
        <div
          {...(hasRail ? { 'data-mechane-viewport-theater': '', 'data-rail-width': railWidth } : {})}
          {...stylex.props(hasRail ? theaterGridStyles[railWidth] : styles.theaterSingle)}
        >
          <div {...stylex.props(styles.stageColumn)}>{stageItems}</div>
          {hasRail ? <ViewportRailPanel rail={resolvedRail} /> : null}
        </div>
        {hasBelow && (
          <div data-mechane-viewport-below="" {...stylex.props(styles.below)}>
            {resolvedBelow}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-mechane-surface="viewport"
      data-mechane-viewport-surface=""
      {...stylex.props(isFlowLayout ? styles.rootFlow : styles.root)}
    >
      {stageItems}
    </div>
  );
}

/**
 * Creates a bounded `Surface<'viewport', Data>` strictly for interactive media viewports (canvas, WebGL, video,
 * isolated iframes, or replay stages) with direct stage resize measurement, integrated timeline/playback controls,
 * optional height-matched theater rail, optional below section, and a compact fact strip.
 */
export function viewportSurface<Data = unknown>(spec: ViewportSurfaceSpec<Data>): Surface<'viewport', Data> {
  return createSurface({
    kind: 'viewport',
    bleed: 'full',
    title: spec.label,
    render: (data) => <MeasuredViewportHost spec={spec} data={data} isPlaceholder={false} />,
    renderPlaceholder: () => <MeasuredViewportHost spec={spec} data={undefined} isPlaceholder={true} />,
  });
}
