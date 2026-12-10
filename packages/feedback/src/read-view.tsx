import * as stylex from '@stylexjs/stylex';
import { CircleAlert } from 'lucide-react';
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../../core/src/index.ts';
import type { SingleBody } from '../../foundations/src/page-types.ts';
import { resolveSurfaceRecord } from '../../foundations/src/surface-descriptor.ts';
import type { SurfaceKind } from '../../foundations/src/surface-descriptor.ts';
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

/** Page-scoped `ReadState` carrying a required `resourceKey` so route switches never leak stale data. */
export type PageRead<Data> =
  | { readonly status: 'pending'; readonly data?: Data | undefined; readonly resourceKey: string }
  | {
      readonly status: 'failed';
      readonly message: string;
      readonly kind?: ReadFailureKind | undefined;
      readonly onRetry?: (() => void) | undefined;
      readonly data?: Data | undefined;
      readonly resourceKey: string;
    }
  | { readonly status: 'ready'; readonly data: Data; readonly resourceKey: string };

/** Extracts the resolved data type from a `ReadState`. */
export type ReadData<Read> = Read extends ReadState<infer Data> ? Data : never;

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
 * Composes a dependent read snapshot whose prerequisite must finish first. Does not call hooks or initiate fetches:
 * while `parent` has no ready data, returns a pending/failed state so downstream verdicts never render prematurely.
 */
export function readAfter<Parent, Child>(
  parent: ReadState<Parent>,
  selectRead: (parent: Parent) => ReadState<Child>,
): ReadState<Child> {
  if (parent.status === 'failed' && (parent.data === undefined || parent.kind === 'forbidden')) {
    return {
      status: 'failed',
      message: parent.message,
      ...(parent.kind !== undefined && { kind: parent.kind }),
      ...(parent.onRetry !== undefined && { onRetry: parent.onRetry }),
      ...(parent.resourceKey !== undefined && { resourceKey: parent.resourceKey }),
    };
  }

  if (parent.data === undefined) {
    return { status: 'pending', ...(parent.resourceKey !== undefined && { resourceKey: parent.resourceKey }) };
  }

  const child = selectRead(parent.data);
  const resourceKey = combineResourceKeys(parent.resourceKey, child.resourceKey);

  if (parent.status === 'failed') {
    const childRetry = child.status === 'failed' ? child.onRetry : undefined;
    const parentRetry = parent.onRetry;
    const hasRetry = parentRetry !== undefined || childRetry !== undefined;

    return {
      status: 'failed',
      message: parent.message,
      ...(parent.kind !== undefined && { kind: parent.kind }),
      ...(hasRetry && {
        onRetry: () => {
          parentRetry?.();
          childRetry?.();
        },
      }),
      ...(parent.kind !== 'forbidden' && child.data !== undefined && { data: child.data }),
      ...(resourceKey !== undefined && { resourceKey }),
    };
  }

  if (parent.status === 'pending' && child.status === 'ready') {
    return { status: 'pending', data: child.data, ...(resourceKey !== undefined && { resourceKey }) };
  }

  return resourceKey !== undefined && child.resourceKey !== resourceKey ? { ...child, resourceKey } : child;
}

export type UseReadAllOptions<Reads extends Readonly<Record<string, ReadState<unknown>>>> = {
  readonly resourceKey: string;
  readonly reads: Reads;
};

/**
 * Atomically combines multiple required `ReadState` inputs into one `PageRead` with strict last-complete-group
 * retention:
 * - While any required read lacks initial data, returns `pending` with no partial data.
 * - Once all required reads are `ready`, records and returns the complete snapshot.
 * - During refreshes or refresh failures, retains the previous complete group (never mixing new and old members).
 * - When `resourceKey` changes or any read reports `kind: 'forbidden'`, immediately discards retained data.
 */
export function useReadAll<const Reads extends Readonly<Record<string, ReadState<unknown>>>>({
  resourceKey,
  reads,
}: UseReadAllOptions<Reads>): PageRead<{ readonly [Key in keyof Reads]: ReadData<Reads[Key]> }> {
  type Combined = { readonly [Key in keyof Reads]: ReadData<Reads[Key]> };

  const lastCompleteRef = useRef<{ readonly resourceKey: string; readonly data: Combined } | null>(null);

  if (lastCompleteRef.current !== null && lastCompleteRef.current.resourceKey !== resourceKey) {
    lastCompleteRef.current = null;
  }

  const entries = Object.entries(reads) as ReadonlyArray<readonly [keyof Reads, ReadState<unknown>]>;
  const hasForbidden = entries.some(([, read]) => read.status === 'failed' && read.kind === 'forbidden');

  if (hasForbidden) {
    lastCompleteRef.current = null;
  }

  const allReady = entries.every(([, read]) => read.status === 'ready');

  if (allReady) {
    const combined = {} as Record<keyof Reads, unknown>;

    for (const [key, read] of entries) {
      combined[key] = (read as Extract<ReadState<unknown>, { readonly status: 'ready' }>).data;
    }

    const complete = combined as Combined;

    lastCompleteRef.current = { resourceKey, data: complete };

    return { status: 'ready', data: complete, resourceKey };
  }

  const retained = lastCompleteRef.current?.resourceKey === resourceKey ? lastCompleteRef.current.data : undefined;
  const failures = entries
    .map(([, read]) => read)
    .filter((read): read is Extract<ReadState<unknown>, { readonly status: 'failed' }> => read.status === 'failed');

  if (failures.length > 0) {
    const primary = failures.find((failure) => failure.kind === 'forbidden') ?? failures[0]!;
    const retries = failures.map((failure) => failure.onRetry).filter((fn): fn is () => void => fn !== undefined);

    return {
      status: 'failed',
      message: primary.message,
      ...(primary.kind !== undefined && { kind: primary.kind }),
      ...(retries.length > 0 && {
        onRetry: () => {
          for (const retry of retries) {
            retry();
          }
        },
      }),
      ...(retained !== undefined && { data: retained }),
      resourceKey,
    };
  }

  return { status: 'pending', ...(retained !== undefined && { data: retained }), resourceKey };
}

/**
 * Combines a pair of independent reads into one `ReadState`. Surfaces any failure with a combined retry handler, stays
 * pending until both values have loaded, and discards stale data on `forbidden` auth loss.
 */
export function combineReadStates<First, Second>(
  first: ReadState<First>,
  second: ReadState<Second>,
): ReadState<readonly [First, Second]> {
  const isForbidden =
    (first.status === 'failed' && first.kind === 'forbidden') ||
    (second.status === 'failed' && second.kind === 'forbidden');
  const pairedData: readonly [First, Second] | undefined =
    !isForbidden && first.data !== undefined && second.data !== undefined ? [first.data, second.data] : undefined;
  const resourceKey = combineResourceKeys(first.resourceKey, second.resourceKey);

  if (first.status === 'failed' || second.status === 'failed') {
    const primary =
      first.status === 'failed' && first.kind === 'forbidden'
        ? first
        : second.status === 'failed' && second.kind === 'forbidden'
          ? second
          : first.status === 'failed'
            ? first
            : (second as Extract<ReadState<Second>, { readonly status: 'failed' }>);
    const firstRetry = first.status === 'failed' ? first.onRetry : undefined;
    const secondRetry = second.status === 'failed' ? second.onRetry : undefined;
    const hasRetry = firstRetry !== undefined || secondRetry !== undefined;

    return {
      status: 'failed',
      message: primary.message,
      ...(primary.kind !== undefined && { kind: primary.kind }),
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

export type ReadViewDescriptorProps<Data, Kind extends SurfaceKind = SurfaceKind> = {
  readonly label?: string | undefined;
  readonly read: PageRead<Data>;
  readonly body: SingleBody<Data, Kind>;
  readonly errorTitle?: string | undefined;
  readonly retryLabel?: string | undefined;
  readonly placeholder?: never;
  readonly render?: never;
};

export type ReadViewInternalProps<Data> = {
  readonly label: string;
  readonly read: ReadState<Data>;
  readonly placeholder: ReactNode;
  /** Expected route/entity identity; if `read.resourceKey` disagrees, renders a cold placeholder instead of stale data. */
  readonly resourceKey?: string | undefined;
  readonly errorTitle?: string | undefined;
  readonly retryLabel?: string | undefined;
  readonly render: (data: Data) => ReactNode;
  readonly body?: never;
};

export type ReadViewProps<Data, Kind extends SurfaceKind = SurfaceKind> =
  | ReadViewDescriptorProps<Data, Kind>
  | ReadViewInternalProps<Data>;

function isDescriptorReadView<Data, Kind extends SurfaceKind>(
  props: ReadViewProps<Data, Kind>,
): props is ReadViewDescriptorProps<Data, Kind> {
  return 'body' in props && props.body !== undefined;
}

/**
 * Renders a geometry-preserving loading placeholder while pending, an inline error with Retry on retryable failures,
 * and the ready surface only when authorized data for the expected `resourceKey` is present. Keeps one stable content
 * branch mounted across `ready -> refreshing -> refresh-failed -> ready` so local UI state is never remounted.
 */
export type SurfaceReadViewProps<Data, Kind extends SurfaceKind = SurfaceKind> = ReadViewDescriptorProps<Data, Kind>;

/** Descriptor-only public wrapper over `ReadView` accepting closed `SingleBody` surfaces only. */
export function SurfaceReadView<Data, Kind extends SurfaceKind = SurfaceKind>(
  props: SurfaceReadViewProps<Data, Kind>,
): ReactNode {
  return <ReadView {...props} />;
}

/** Internal read boundary supporting library-owned `placeholder`/`render` compositions. */
export const InternalReadView = ReadView;

export function ReadView<Data, Kind extends SurfaceKind = SurfaceKind>(props: ReadViewProps<Data, Kind>): ReactNode {
  const isDescriptor = isDescriptorReadView(props);
  const label = props.label ?? 'Content';
  const read = props.read;
  const resourceKey = isDescriptor ? props.read.resourceKey : props.resourceKey;
  const errorTitle = props.errorTitle;
  const retryLabel = props.retryLabel ?? 'Retry';

  const descriptorRecord = isDescriptor ? resolveSurfaceRecord(props.body.surface) : null;
  const surfaceHost = {
    surfaceId: `read-view-${descriptorRecord?.kind ?? 'surface'}`,
    owner: 'read-view' as const,
    isTabSoleSurface: false,
  };

  const placeholder = isDescriptor ? descriptorRecord!.renderPlaceholder(surfaceHost) : props.placeholder;

  const isResourceMismatch =
    resourceKey !== undefined && read.resourceKey !== undefined && read.resourceKey !== resourceKey;
  const effectiveRead: ReadState<Data> = isResourceMismatch ? { status: 'pending', resourceKey } : read;
  const resolvedResourceKey = resourceKey ?? effectiveRead.resourceKey;
  const isForbidden = effectiveRead.status === 'failed' && effectiveRead.kind === 'forbidden';
  const hasData = !isForbidden && effectiveRead.data !== undefined;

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

  const content =
    effectiveRead.data === undefined
      ? null
      : isDescriptor
        ? descriptorRecord!.render(effectiveRead.data, surfaceHost)
        : props.render(effectiveRead.data);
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
