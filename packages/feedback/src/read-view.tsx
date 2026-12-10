import * as stylex from '@stylexjs/stylex';
import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../../core/src/index.ts';
import { colors, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { AsyncRegion } from './async-region.tsx';
import type { AsyncRegionReadState } from './async-region.tsx';
import { EmptyState } from './feedback.tsx';

const styles = stylex.create({
  contentSlot: { display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0 },
  staleBanner: {
    display: 'flex',
    flexWrap: 'wrap',
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBlockEnd: spacing.sm,
    paddingBlock: spacing.xs,
    paddingInline: spacing.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.danger,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
  },
  staleMessage: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
  staleIcon: { flexShrink: 0, color: colors.danger },
});

/**
 * Classifies a failed read outcome so retryable errors offer Retry while terminal destination outcomes (`forbidden`,
 * `not-found`, `unavailable`) render calm states without misleading retry actions.
 */
export type ReadFailureKind = 'retryable' | 'forbidden' | 'not-found' | 'unavailable';

const DEFAULT_ERROR_TITLES: Record<ReadFailureKind, string> = {
  'retryable': 'Could not load data',
  'forbidden': 'Access denied',
  'not-found': 'Not found',
  'unavailable': 'Unavailable',
};

/**
 * Canonical async read contract shared across charts, diagrams, metrics, record views, and collections. Forces explicit
 * handling of pending and failed reads so surfaces never flash empty copy while loading or on error.
 */
export type ReadState<Data> =
  | { readonly status: 'pending'; readonly data?: Data | undefined; readonly resourceKey?: string | undefined }
  | {
      readonly status: 'failed';
      readonly message: string;
      readonly kind?: ReadFailureKind | undefined;
      readonly onRetry?: (() => void) | undefined;
      readonly data?: Data | undefined;
      readonly resourceKey?: string | undefined;
    }
  | { readonly status: 'ready'; readonly data: Data; readonly resourceKey?: string | undefined };

/** Transforms the data inside a `ReadState` while preserving pending/failed metadata, resourceKey, and retry handlers. */
export function mapReadState<Input, Output>(
  read: ReadState<Input>,
  transform: (data: Input) => Output,
): ReadState<Output> {
  if (read.status === 'ready') {
    return {
      status: 'ready',
      data: transform(read.data),
      ...(read.resourceKey !== undefined && { resourceKey: read.resourceKey }),
    };
  }

  if (read.status === 'pending') {
    return {
      status: 'pending',
      ...(read.data !== undefined && { data: transform(read.data) }),
      ...(read.resourceKey !== undefined && { resourceKey: read.resourceKey }),
    };
  }

  return {
    status: 'failed',
    message: read.message,
    ...(read.kind !== undefined && { kind: read.kind }),
    ...(read.onRetry !== undefined && { onRetry: read.onRetry }),
    ...(read.data !== undefined && { data: transform(read.data) }),
    ...(read.resourceKey !== undefined && { resourceKey: read.resourceKey }),
  };
}

function combineResourceKeys(firstKey: string | undefined, secondKey: string | undefined): string | undefined {
  if (firstKey === undefined) {
    return secondKey;
  }

  if (secondKey === undefined || firstKey === secondKey) {
    return firstKey;
  }

  return `${firstKey}::${secondKey}`;
}

/**
 * Combines a pair of independent reads into one `ReadState`. Surfaces any failure with a combined retry handler, stays
 * pending until both values have loaded, and preserves stale paired data during refreshes.
 */
export function combineReadStates<First, Second>(
  first: ReadState<First>,
  second: ReadState<Second>,
): ReadState<readonly [First, Second]> {
  const pairedData: readonly [First, Second] | undefined =
    first.data !== undefined && second.data !== undefined ? [first.data, second.data] : undefined;
  const resourceKey = combineResourceKeys(first.resourceKey, second.resourceKey);

  if (first.status === 'failed' || second.status === 'failed') {
    const message = first.status === 'failed' ? first.message : second.status === 'failed' ? second.message : '';
    const kind = first.status === 'failed' ? first.kind : second.status === 'failed' ? second.kind : undefined;
    const firstRetry = first.status === 'failed' ? first.onRetry : undefined;
    const secondRetry = second.status === 'failed' ? second.onRetry : undefined;
    const hasRetry = firstRetry !== undefined || secondRetry !== undefined;

    return {
      status: 'failed',
      message,
      ...(kind !== undefined && { kind }),
      ...(hasRetry && {
        onRetry: () => {
          firstRetry?.();
          secondRetry?.();
        },
      }),
      ...(pairedData !== undefined && { data: pairedData }),
      ...(resourceKey !== undefined && { resourceKey }),
    };
  }

  if (first.status === 'ready' && second.status === 'ready') {
    return { status: 'ready', data: [first.data, second.data], ...(resourceKey !== undefined && { resourceKey }) };
  }

  return {
    status: 'pending',
    ...(pairedData !== undefined && { data: pairedData }),
    ...(resourceKey !== undefined && { resourceKey }),
  };
}

export type ReadViewProps<Data> = {
  readonly label: string;
  readonly read: ReadState<Data>;
  readonly placeholder: ReactNode;
  /** Expected route/entity identity; if `read.resourceKey` disagrees, renders a cold placeholder instead of stale data. */
  readonly resourceKey?: string | undefined;
  readonly errorTitle?: string | undefined;
  readonly retryLabel?: string | undefined;
  readonly render: (data: Data) => ReactNode;
};

/**
 * Renders a geometry-preserving loading placeholder while pending, an inline error with Retry on retryable failures,
 * and the ready surface only when authorized data for the expected `resourceKey` is present. Keeps one stable content
 * branch mounted across `ready -> refreshing -> refresh-failed -> ready` so local UI state is never remounted.
 */
export function ReadView<Data>({
  label,
  read,
  placeholder,
  resourceKey,
  errorTitle,
  retryLabel = 'Retry',
  render,
}: ReadViewProps<Data>): ReactNode {
  const isResourceMismatch =
    resourceKey !== undefined && read.resourceKey !== undefined && read.resourceKey !== resourceKey;
  const effectiveRead: ReadState<Data> = isResourceMismatch ? { status: 'pending', resourceKey } : read;
  const resolvedResourceKey = resourceKey ?? effectiveRead.resourceKey;
  const hasData = effectiveRead.data !== undefined;

  if (!hasData && effectiveRead.status === 'pending') {
    return (
      <AsyncRegion
        label={label}
        state="pending"
        readState="cold"
        {...(resolvedResourceKey !== undefined && { resourceKey: resolvedResourceKey })}
        placeholder={placeholder}
      />
    );
  }

  if (!hasData && effectiveRead.status === 'failed') {
    const failureKind: ReadFailureKind = effectiveRead.kind ?? 'retryable';
    const isRetryable = failureKind === 'retryable';
    const resolvedErrorTitle = errorTitle ?? DEFAULT_ERROR_TITLES[failureKind];

    return (
      <AsyncRegion
        label={label}
        state="failed"
        readState="failed"
        {...(resolvedResourceKey !== undefined && { resourceKey: resolvedResourceKey })}
        placeholder={placeholder}
      >
        <EmptyState
          title={resolvedErrorTitle}
          action={
            !isRetryable || effectiveRead.onRetry === undefined ? undefined : (
              <Button variant="outline" density="compact" onClick={() => effectiveRead.onRetry?.()}>
                {retryLabel}
              </Button>
            )
          }
        >
          {effectiveRead.message}
        </EmptyState>
      </AsyncRegion>
    );
  }

  const content = effectiveRead.data === undefined ? null : render(effectiveRead.data);
  const staleFailure = effectiveRead.status === 'failed' ? effectiveRead : null;
  const isStaleRetryable = staleFailure !== null && (staleFailure.kind ?? 'retryable') === 'retryable';
  const readStateMarker: AsyncRegionReadState = effectiveRead.status === 'ready' ? 'ready' : 'retained';

  return (
    <AsyncRegion
      label={label}
      state="ready"
      isRefreshing={effectiveRead.status === 'pending'}
      readState={readStateMarker}
      {...(resolvedResourceKey !== undefined && { resourceKey: resolvedResourceKey })}
      placeholder={placeholder}
    >
      <div {...stylex.props(styles.contentSlot)}>
        {staleFailure !== null ? (
          <div role="alert" {...stylex.props(styles.staleBanner)}>
            <span {...stylex.props(styles.staleMessage)}>
              <CircleAlert size={14} aria-hidden {...stylex.props(styles.staleIcon)} />
              <span>{staleFailure.message}</span>
            </span>
            {isStaleRetryable && staleFailure.onRetry !== undefined && (
              <Button variant="outline" density="compact" onClick={() => staleFailure.onRetry?.()}>
                {retryLabel}
              </Button>
            )}
          </div>
        ) : null}
        {content}
      </div>
    </AsyncRegion>
  );
}
