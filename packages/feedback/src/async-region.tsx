import * as stylex from '@stylexjs/stylex';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { accessibility } from '../../foundations/src/accessibility.ts';
import { conditions, loading } from '../../foundations/src/constants.stylex.ts';
import { colors, motion } from '../../foundations/src/tokens.stylex.ts';

type LoadingClock = { readonly identity: string | number; readonly startedAt: number };

const LoadingStarted = createContext<LoadingClock | undefined>(undefined);
const RevealingTogether = createContext(false);
const reveal = stylex.keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
const MILLISECONDS_PER_SECOND = 1000;
const PLACEHOLDER_DELAY_MS = loading.delaySeconds * MILLISECONDS_PER_SECOND;

const styles = stylex.create({
  region: { position: 'relative', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', flex: 1 },
  content: { minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', flex: 1 },
  hidden: { visibility: 'hidden' },
  refreshing: {
    position: 'absolute',
    insetInline: 0,
    top: 0,
    height: 2,
    backgroundColor: colors.accent,
    pointerEvents: 'none',
  },
  reveal: {
    animationName: { default: reveal, [conditions.reducedMotion]: 'none' },
    animationDuration: `${loading.revealMs}ms`,
    animationTimingFunction: motion.easing,
  },
  placeholderReveal: { animationDuration: `${loading.placeholderMs}ms` },
  imageReveal: { animationDuration: `${loading.imageRevealMs}ms` },
});

const presentationStyles = { content: null, image: styles.imageReveal };

export type LoadingScopeProps = {
  readonly identity: string | number;
  /** Preserve elapsed loading time when a document hands its first read to React. */
  readonly initialStartedAt?: number;
  readonly children: ReactNode;
};

export function LoadingScope({ identity, initialStartedAt, children }: LoadingScopeProps): ReactNode {
  const [clock, setClock] = useState(() => ({ identity, startedAt: initialStartedAt ?? Date.now() }));
  let current = clock;

  if (clock.identity !== identity) {
    current = { identity, startedAt: Date.now() };

    setClock(current);
  }

  return <LoadingStarted value={current}>{children}</LoadingStarted>;
}

export type ContentRevealProps = {
  readonly shouldEnter: boolean;
  readonly presentation?: 'content' | 'image';
  readonly children: ReactNode;
};

type ContentRevealFrameProps = ContentRevealProps & { readonly isBusy?: boolean | undefined };

function ContentRevealFrame({
  shouldEnter,
  presentation = 'content',
  isBusy = false,
  children,
}: ContentRevealFrameProps): ReactNode {
  const isAncestorRevealing = useContext(RevealingTogether);
  const [isRevealing, setIsRevealing] = useState(shouldEnter && !isAncestorRevealing);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = content.current;

    if (!isRevealing || element === null) {
      return;
    }

    let isCurrent = true;

    void Promise.allSettled(element.getAnimations().map((animation) => animation.finished)).then(() => {
      if (isCurrent) {
        setIsRevealing(false);
      }
    });

    return () => {
      isCurrent = false;
    };
  }, [isRevealing]);

  return (
    <div
      ref={content}
      aria-busy={isBusy ? true : undefined}
      {...stylex.props(styles.content, isRevealing && styles.reveal, presentationStyles[presentation])}
    >
      <RevealingTogether value={isAncestorRevealing || isRevealing}>{children}</RevealingTogether>
    </div>
  );
}

export function ContentReveal(props: ContentRevealProps): ReactNode {
  return <ContentRevealFrame {...props} />;
}

export type AsyncRegionState = 'pending' | 'ready' | 'failed';
export type AsyncRegionReadState = 'cold' | 'retained' | 'ready' | 'failed';

export type AsyncRegionProps = {
  readonly placeholderDelayMs?: number;
  readonly label: string;
  readonly presentation?: 'content' | 'image';
  /** Explicit read-state marker emitted on `data-mechane-read-state` for navigation no-flash checks. */
  readonly readState?: AsyncRegionReadState | undefined;
  /** Optional route/entity identity emitted on `data-mechane-resource-key`. */
  readonly resourceKey?: string | undefined;
} & (
  | { readonly state: 'pending'; readonly placeholder: ReactNode; readonly children?: never }
  | {
      readonly state: 'ready';
      readonly placeholder?: ReactNode;
      /** Marks the retained content wrapper busy during a background refresh without unmounting children. */
      readonly isRefreshing?: boolean | undefined;
      readonly hasRefreshStatus?: boolean | undefined;
      readonly children: ReactNode;
    }
  | { readonly state: 'failed'; readonly placeholder?: ReactNode; readonly children: ReactNode }
);

function useElapsed(startedAt: number, delayMs: number): boolean {
  const [visibleSince, setVisibleSince] = useState(() => (Date.now() - startedAt >= delayMs ? startedAt : undefined));
  useEffect(() => {
    if (visibleSince === startedAt) return;
    const remaining = Math.max(0, delayMs - (Date.now() - startedAt));
    const timer = setTimeout(() => setVisibleSince(startedAt), remaining);
    return () => clearTimeout(timer);
  }, [startedAt, delayMs, visibleSince]);
  return visibleSince === startedAt;
}

/** Reserve chrome on the same clock as its body, without announcing the same read twice. */
export function PendingChrome({ children }: { readonly children: ReactNode }): ReactNode {
  const scope = useContext(LoadingStarted);
  const [start] = useState(Date.now);
  const visible = useElapsed(scope?.startedAt ?? start, PLACEHOLDER_DELAY_MS);
  return (
    <>
      <span data-mechane-sr-only="" {...stylex.props(accessibility.hidden)}>
        Page loading
      </span>
      <span aria-hidden {...stylex.props(!visible && styles.hidden)}>
        {children}
      </span>
    </>
  );
}

// A refetch belongs to the current region. It must never add a row or displace toolbar actions.
function RefreshSignal({ label }: { readonly label: string }): ReactNode {
  const [start] = useState(Date.now);
  const visible = useElapsed(start, PLACEHOLDER_DELAY_MS);
  return visible ? (
    <span role="status" data-mechane-freshness="syncing" {...stylex.props(styles.refreshing)}>
      <span {...stylex.props(accessibility.hidden)}>Updating {label}</span>
    </span>
  ) : null;
}

type PendingContentProps = {
  readonly placeholderDelayMs: number;
  readonly label: string;
  readonly placeholder: ReactNode;
  readonly startedAt: number;
  readonly presentation: 'content' | 'image';
};

function PendingContent({
  label,
  placeholder,
  startedAt,
  placeholderDelayMs,
  presentation,
}: PendingContentProps): ReactNode {
  const isVisible = useElapsed(startedAt, placeholderDelayMs);
  const isImage = presentation === 'image';

  return (
    <>
      <div aria-busy {...stylex.props(styles.content)}>
        <div
          aria-hidden
          inert
          {...stylex.props(
            styles.content,
            !isImage && !isVisible && styles.hidden,
            !isImage && isVisible && styles.reveal,
            styles.placeholderReveal,
          )}
        >
          {placeholder}
        </div>
      </div>
      {isVisible && (
        <span role="status" data-mechane-sr-only="" {...stylex.props(accessibility.hidden)}>
          {label}
        </span>
      )}
    </>
  );
}

export function AsyncRegion(props: AsyncRegionProps): ReactNode {
  const scope = useContext(LoadingStarted);

  const delay = props.placeholderDelayMs ?? PLACEHOLDER_DELAY_MS;
  const [presentation, setPresentation] = useState(() => ({
    state: props.state,
    scope,
    startedAt: scope?.startedAt ?? Date.now(),
    resourceKey: props.resourceKey,
    shouldEnter: false,
  }));

  let current = presentation;

  if (
    presentation.scope !== scope ||
    presentation.state !== props.state ||
    presentation.resourceKey !== props.resourceKey
  ) {
    const hasScopeChanged = presentation.scope !== scope;
    let startedAt = presentation.startedAt;

    if (hasScopeChanged) {
      startedAt = scope?.startedAt ?? Date.now();
    } else if (props.state === 'pending') {
      startedAt = Date.now();
    }

    current = {
      state: props.state,
      scope,
      startedAt,
      resourceKey: props.resourceKey,
      shouldEnter:
        !hasScopeChanged &&
        presentation.resourceKey === props.resourceKey &&
        presentation.state === 'pending' &&
        props.state === 'ready' &&
        (props.presentation === 'image' || Date.now() - startedAt >= delay),
    };

    setPresentation(current);
  }

  const resolvedReadState: AsyncRegionReadState =
    props.readState ??
    (props.state === 'pending'
      ? 'cold'
      : props.state === 'failed'
        ? 'failed'
        : props.isRefreshing
          ? 'retained'
          : 'ready');

  return (
    <div
      data-mechane-read-state={resolvedReadState}
      {...(props.resourceKey !== undefined && { 'data-mechane-resource-key': props.resourceKey })}
      {...stylex.props(styles.region)}
    >
      {props.state === 'pending' ? (
        <PendingContent
          placeholderDelayMs={delay}
          label={props.label}
          placeholder={props.placeholder}
          startedAt={current.startedAt}
          presentation={props.presentation ?? 'content'}
        />
      ) : props.state === 'failed' ? (
        <div {...stylex.props(styles.content)}>{props.children}</div>
      ) : (
        <ContentRevealFrame
          shouldEnter={current.shouldEnter}
          presentation={props.presentation ?? 'content'}
          isBusy={props.isRefreshing}
        >
          {props.children}
        </ContentRevealFrame>
      )}
      {props.state === 'ready' && props.isRefreshing && !props.hasRefreshStatus && (
        <RefreshSignal key={props.resourceKey} label={props.label} />
      )}
    </div>
  );
}
