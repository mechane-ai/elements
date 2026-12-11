import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Status } from '../../core/src/index.ts';
import type { SyncVoid } from '../../foundations/src/action.ts';
import { resolveFacts, resolveValue } from '../../foundations/src/page-types.ts';
import type { Fact, SemanticTone, UpToFour, Value } from '../../foundations/src/page-types.ts';
import { createSurface, isSurface, resolveSurfaceRecord } from '../../foundations/src/surface-descriptor.ts';
import type { LeafDocumentSurfaceKind, Surface, SurfaceHostContext } from '../../foundations/src/surface-descriptor.ts';
import { colors, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { useScrollTabIndex } from '../../foundations/src/use-scroll-tab-index.ts';
import { CodeBlock } from './code/code-block.tsx';
import type { CodeAnnotation, CodeSelection } from './code/code-block.tsx';
import type { DiffAnnotation, DiffSource } from './diff/diff-source.ts';
import { DiffViewer } from './diff/diff-viewer.tsx';
import { hasRenderableNode } from './has-renderable-node.ts';
import { JsonViewer } from './json-viewer.tsx';
import type { JsonValue } from './json-viewer.tsx';
import { LogViewer } from './log-viewer.tsx';
import { Markdown } from './markdown/markdown.tsx';
import type { MarkdownProps } from './markdown/markdown.tsx';
import { MediaViewer, MediaViewerPlaceholder } from './media-viewer.tsx';
import type { MediaViewerProps } from './media-viewer.tsx';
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
  /**
   * Optional full-width section rendered cleanly below the stage (and optional rail) without clipping.
   * Prefer composing sibling views with `sectionsSurface` or passing a closed `Surface` descriptor.
   *
   * @deprecated Passing raw `ReactNode` (or `(data) => ReactNode`) to `below` is deprecated; use `sectionsSurface` or
   * pass a closed `Surface` descriptor instead.
   */
  readonly below?: Surface<LeafDocumentSurfaceKind, Data> | Value<Data, ReactNode> | undefined;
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
  factToneNeutral: { color: colors.ink },
  factTonePositive: { color: colors.accent },
  factToneWarning: { color: colors.warning },
  factToneNegative: { color: colors.danger },
  defaultOverlay: { display: 'flex', alignItems: 'center', justifyContent: 'center' },
  contentRoot: { display: 'flex', flexDirection: 'column', minWidth: 0, width: '100%' },
  viewerPlaceholderHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBlock: spacing.sm,
    paddingInline: spacing.md,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: colors.canvas,
  },
  viewerPlaceholderBody: { display: 'flex', flexDirection: 'column', gap: spacing.sm, padding: spacing.md },
  markdownPlaceholder: { display: 'flex', flexDirection: 'column', gap: spacing.md, minWidth: 0 },
  skeletonLine: { display: 'block', height: 12, borderRadius: radii.sm, backgroundColor: colors.line },
  skeletonTitle: { display: 'block', height: 18, width: '36%', borderRadius: radii.sm, backgroundColor: colors.line },
  skeletonWide: { width: '92%' },
  skeletonMedium: { width: '74%' },
  skeletonShort: { width: '48%' },
  skeletonHeaderLabel: { width: '22%' },
});

const factToneStyles = {
  neutral: styles.factToneNeutral,
  positive: styles.factTonePositive,
  warning: styles.factToneWarning,
  negative: styles.factToneNegative,
} satisfies Record<SemanticTone, stylex.StyleXStyles>;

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
  host,
}: {
  readonly spec: ViewportSurfaceSpec<Data>;
  readonly data: Data | undefined;
  readonly isPlaceholder: boolean;
  readonly host: SurfaceHostContext;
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
  const resolvedFacts = !isPlaceholder ? resolveFacts(spec.facts, data as Data) : [];
  const resolvedRail = !isPlaceholder && spec.rail !== undefined ? resolveValue(spec.rail, data as Data) : null;
  const belowSurfaceRecord = isSurface(spec.below) ? resolveSurfaceRecord(spec.below) : null;
  const belowHost: SurfaceHostContext = {
    surfaceId: `${host.surfaceId}-below`,
    owner: 'section',
    isTabSoleSurface: false,
    ...(host.isInspectorRail !== undefined && { isInspectorRail: host.isInspectorRail }),
  };
  const resolvedBelow: ReactNode =
    belowSurfaceRecord !== null
      ? isPlaceholder
        ? belowSurfaceRecord.renderPlaceholder(belowHost)
        : belowSurfaceRecord.render(data as Data, belowHost)
      : !isPlaceholder && spec.below !== undefined
        ? resolveValue(spec.below as Value<Data, ReactNode>, data as Data)
        : null;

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
        <dl data-mechane-fact-list="" {...stylex.props(styles.factRow)}>
          {resolvedFacts.map((fact) => (
            <div key={fact.label} {...stylex.props(styles.factItem)}>
              <dt {...stylex.props(styles.factLabel)}>{fact.label}</dt>
              <dd
                {...(fact.tone !== undefined && { 'data-mechane-fact-tone': fact.tone })}
                {...stylex.props(styles.factValue, fact.tone !== undefined && factToneStyles[fact.tone])}
              >
                {fact.value}
              </dd>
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
    render: (data, host) => <MeasuredViewportHost spec={spec} data={data} isPlaceholder={false} host={host} />,
    renderPlaceholder: (host) => <MeasuredViewportHost spec={spec} data={undefined} isPlaceholder={true} host={host} />,
  });
}

/** Supported first-party content viewer kinds for `contentSurface`. */
export type ContentSurfaceKind = 'code' | 'diff' | 'log' | 'markdown' | 'json' | 'media';

export type CodeContentSurfaceSpec<Data = unknown> = {
  readonly kind: 'code';
  readonly code: Value<Data, string>;
  readonly language?: Value<Data, string | undefined> | undefined;
  readonly filename?: Value<Data, string | undefined> | undefined;
  readonly variant?: 'default' | 'embedded' | undefined;
  readonly isStreaming?: Value<Data, boolean | undefined> | undefined;
  readonly shouldWrap?: boolean | undefined;
  readonly showLineNumbers?: boolean | undefined;
  readonly selectedLines?: Value<Data, CodeSelection | undefined> | undefined;
  readonly annotations?: Value<Data, ReadonlyArray<CodeAnnotation> | undefined> | undefined;
  readonly maxHeight?: number | undefined;
  readonly maxLines?: number | undefined;
};

export type DiffContentSurfaceSpec<Data = unknown> = {
  readonly kind: 'diff';
  readonly label: Value<Data, string>;
  readonly source: Value<Data, DiffSource>;
  readonly layout?: 'unified' | 'split' | undefined;
  readonly shouldWrap?: boolean | undefined;
  readonly annotations?: Value<Data, ReadonlyArray<DiffAnnotation> | undefined> | undefined;
  readonly maxHeight?: number | undefined;
};

export type LogContentSurfaceSpec<Data = unknown> = {
  readonly kind: 'log';
  readonly label: Value<Data, string>;
  readonly output: Value<Data, string>;
  readonly variant?: 'default' | 'embedded' | undefined;
  readonly maxLines?: number | undefined;
  readonly maxHeight?: number | undefined;
  readonly isRunning?: Value<Data, boolean | undefined> | undefined;
};

export type MarkdownContentSurfaceSpec<Data = unknown> = {
  readonly kind: 'markdown';
  readonly content: Value<Data, string>;
  readonly label?: Value<Data, string | undefined> | undefined;
  readonly isStreaming?: Value<Data, boolean | undefined> | undefined;
  readonly headingLevel?: MarkdownProps['headingLevel'];
  readonly tone?: MarkdownProps['tone'];
  readonly weight?: MarkdownProps['weight'];
  readonly renderLink?: MarkdownProps['renderLink'];
  readonly remarkPlugins?: MarkdownProps['remarkPlugins'];
};

export type JsonContentSurfaceSpec<Data = unknown> = {
  readonly kind: 'json';
  readonly label: Value<Data, string>;
  readonly value: Value<Data, JsonValue>;
  readonly title?: Value<Data, string | undefined> | undefined;
  readonly variant?: 'default' | 'embedded' | undefined;
  readonly defaultExpandedDepth?: number | undefined;
  readonly maxDepth?: number | undefined;
  readonly maxEntries?: number | undefined;
  readonly maxHeight?: number | 'none' | undefined;
  readonly allowRawToggle?: boolean | undefined;
  readonly defaultView?: 'tree' | 'code' | undefined;
};

export type MediaContentSurfaceSpec<Data = unknown> = {
  readonly kind: 'media';
  readonly mediaKind: Value<Data, MediaViewerProps['kind']>;
  readonly src: Value<Data, string>;
  readonly label: Value<Data, string>;
  readonly widthPixels: Value<Data, number>;
  readonly heightPixels: Value<Data, number>;
  readonly onError?: (() => void) | undefined;
};

export type ContentSurfaceSpec<Data = unknown> =
  | CodeContentSurfaceSpec<Data>
  | DiffContentSurfaceSpec<Data>
  | LogContentSurfaceSpec<Data>
  | MarkdownContentSurfaceSpec<Data>
  | JsonContentSurfaceSpec<Data>
  | MediaContentSurfaceSpec<Data>;

function renderContentPlaceholder(kind: ContentSurfaceKind): ReactNode {
  if (kind === 'media') {
    return (
      <div data-mechane-placeholder="" data-mechane-content-placeholder="media" {...stylex.props(styles.contentRoot)}>
        <MediaViewerPlaceholder />
      </div>
    );
  }

  if (kind === 'markdown') {
    return (
      <div
        aria-hidden
        data-mechane-placeholder=""
        data-mechane-content-placeholder="markdown"
        {...stylex.props(styles.markdownPlaceholder)}
      >
        <span data-mechane-skeleton="" {...stylex.props(styles.skeletonTitle)} />
        <span data-mechane-skeleton="" {...stylex.props(styles.skeletonLine, styles.skeletonWide)} />
        <span data-mechane-skeleton="" {...stylex.props(styles.skeletonLine, styles.skeletonMedium)} />
        <span data-mechane-skeleton="" {...stylex.props(styles.skeletonLine, styles.skeletonShort)} />
      </div>
    );
  }

  return (
    <div
      aria-hidden
      data-mechane-placeholder=""
      data-mechane-content-placeholder={kind}
      {...stylex.props(viewerStyles.root, styles.contentRoot)}
    >
      <div {...stylex.props(styles.viewerPlaceholderHeader)}>
        <span data-mechane-skeleton="" {...stylex.props(styles.skeletonLine, styles.skeletonHeaderLabel)} />
      </div>
      <div {...stylex.props(styles.viewerPlaceholderBody)}>
        <span data-mechane-skeleton="" {...stylex.props(styles.skeletonLine, styles.skeletonWide)} />
        <span data-mechane-skeleton="" {...stylex.props(styles.skeletonLine, styles.skeletonMedium)} />
        <span data-mechane-skeleton="" {...stylex.props(styles.skeletonLine, styles.skeletonWide)} />
        <span data-mechane-skeleton="" {...stylex.props(styles.skeletonLine, styles.skeletonShort)} />
      </div>
    </div>
  );
}

/**
 * Creates a closed opaque `Surface<'content', Data>` wrapping first-party `/content` viewers (`CodeBlock`,
 * `DiffViewer`, `LogViewer`, `Markdown`, `JsonViewer`, `MediaViewer`) with geometry-matched cold-start placeholders.
 */
export function contentSurface<Data = unknown>(spec: ContentSurfaceSpec<Data>): Surface<'content', Data> {
  return createSurface({
    kind: 'content',
    bleed: spec.kind === 'markdown' ? 'reading' : 'inset',
    render: (data) => {
      switch (spec.kind) {
        case 'code': {
          const code = resolveValue(spec.code, data);
          const language = spec.language !== undefined ? resolveValue(spec.language, data) : undefined;
          const filename = spec.filename !== undefined ? resolveValue(spec.filename, data) : undefined;
          const isStreaming = spec.isStreaming !== undefined ? resolveValue(spec.isStreaming, data) : undefined;
          const selectedLines = spec.selectedLines !== undefined ? resolveValue(spec.selectedLines, data) : undefined;
          const annotations = spec.annotations !== undefined ? resolveValue(spec.annotations, data) : undefined;

          return (
            <div data-mechane-surface="content" data-mechane-content-kind="code" {...stylex.props(styles.contentRoot)}>
              <CodeBlock
                code={code}
                {...(language !== undefined && { language })}
                {...(filename !== undefined && { filename })}
                {...(spec.variant !== undefined && { variant: spec.variant })}
                {...(isStreaming !== undefined && { isStreaming })}
                {...(spec.shouldWrap !== undefined && { shouldWrap: spec.shouldWrap })}
                {...(spec.showLineNumbers !== undefined && { showLineNumbers: spec.showLineNumbers })}
                {...(selectedLines !== undefined && { selectedLines })}
                {...(annotations !== undefined && { annotations })}
                {...(spec.maxHeight !== undefined && { maxHeight: spec.maxHeight })}
                {...(spec.maxLines !== undefined && { maxLines: spec.maxLines })}
              />
            </div>
          );
        }

        case 'diff': {
          const label = resolveValue(spec.label, data);
          const source = resolveValue(spec.source, data);
          const annotations = spec.annotations !== undefined ? resolveValue(spec.annotations, data) : undefined;

          return (
            <div data-mechane-surface="content" data-mechane-content-kind="diff" {...stylex.props(styles.contentRoot)}>
              <DiffViewer
                {...source}
                label={label}
                {...(spec.layout !== undefined && { layout: spec.layout })}
                {...(spec.shouldWrap !== undefined && { shouldWrap: spec.shouldWrap })}
                {...(annotations !== undefined && { annotations })}
                {...(spec.maxHeight !== undefined && { maxHeight: spec.maxHeight })}
              />
            </div>
          );
        }

        case 'log': {
          const label = resolveValue(spec.label, data);
          const output = resolveValue(spec.output, data);
          const isRunning = spec.isRunning !== undefined ? resolveValue(spec.isRunning, data) : undefined;

          return (
            <div data-mechane-surface="content" data-mechane-content-kind="log" {...stylex.props(styles.contentRoot)}>
              <LogViewer
                label={label}
                output={output}
                {...(spec.variant !== undefined && { variant: spec.variant })}
                {...(spec.maxLines !== undefined && { maxLines: spec.maxLines })}
                {...(spec.maxHeight !== undefined && { maxHeight: spec.maxHeight })}
                {...(isRunning !== undefined && { isRunning })}
              />
            </div>
          );
        }

        case 'markdown': {
          const content = resolveValue(spec.content, data);
          const label = spec.label !== undefined ? resolveValue(spec.label, data) : undefined;
          const isStreaming = spec.isStreaming !== undefined ? resolveValue(spec.isStreaming, data) : undefined;

          return (
            <div
              data-mechane-surface="content"
              data-mechane-content-kind="markdown"
              {...stylex.props(styles.contentRoot)}
            >
              <Markdown
                {...(label !== undefined && { label })}
                {...(isStreaming !== undefined && { isStreaming })}
                {...(spec.headingLevel !== undefined && { headingLevel: spec.headingLevel })}
                {...(spec.tone !== undefined && { tone: spec.tone })}
                {...(spec.weight !== undefined && { weight: spec.weight })}
                {...(spec.renderLink !== undefined && { renderLink: spec.renderLink })}
                {...(spec.remarkPlugins !== undefined && { remarkPlugins: spec.remarkPlugins })}
              >
                {content}
              </Markdown>
            </div>
          );
        }

        case 'json': {
          const label = resolveValue(spec.label, data);
          const value = resolveValue(spec.value, data);
          const title = spec.title !== undefined ? resolveValue(spec.title, data) : undefined;

          return (
            <div data-mechane-surface="content" data-mechane-content-kind="json" {...stylex.props(styles.contentRoot)}>
              <JsonViewer
                label={label}
                value={value}
                {...(title !== undefined && { title })}
                {...(spec.variant !== undefined && { variant: spec.variant })}
                {...(spec.defaultExpandedDepth !== undefined && { defaultExpandedDepth: spec.defaultExpandedDepth })}
                {...(spec.maxDepth !== undefined && { maxDepth: spec.maxDepth })}
                {...(spec.maxEntries !== undefined && { maxEntries: spec.maxEntries })}
                {...(spec.maxHeight !== undefined && { maxHeight: spec.maxHeight })}
                {...(spec.allowRawToggle !== undefined && { allowRawToggle: spec.allowRawToggle })}
                {...(spec.defaultView !== undefined && { defaultView: spec.defaultView })}
              />
            </div>
          );
        }

        case 'media': {
          const mediaKind = resolveValue(spec.mediaKind, data);
          const src = resolveValue(spec.src, data);
          const label = resolveValue(spec.label, data);
          const widthPixels = resolveValue(spec.widthPixels, data);
          const heightPixels = resolveValue(spec.heightPixels, data);

          return (
            <div data-mechane-surface="content" data-mechane-content-kind="media" {...stylex.props(styles.contentRoot)}>
              <MediaViewer
                kind={mediaKind}
                src={src}
                label={label}
                widthPixels={widthPixels}
                heightPixels={heightPixels}
                {...(spec.onError !== undefined && { onError: spec.onError })}
              />
            </div>
          );
        }
      }
    },
    renderPlaceholder: () => renderContentPlaceholder(spec.kind),
  });
}
