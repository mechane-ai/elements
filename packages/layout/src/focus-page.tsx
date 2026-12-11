import * as stylex from '@stylexjs/stylex';
import { CircleAlert } from 'lucide-react';
import { useEffect, useId } from 'react';
import type { ReactNode } from 'react';
import { ActionCallout, Button, Heading, Status } from '../../core/src/index.ts';
import { AsyncRegion } from '../../feedback/src/async-region.tsx';
import { EmptyState } from '../../feedback/src/feedback.tsx';
import type { PageRead, ReadFailureKind } from '../../feedback/src/read-view.tsx';
import { SkeletonText } from '../../feedback/src/skeleton.tsx';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type {
  AlertSpec,
  BoundedPageActions,
  RemovedPageSlots,
  SingleBody,
  StatusSpec,
  Value,
} from '../../foundations/src/page-types.ts';
import { resolveSurfaceRecord } from '../../foundations/src/surface-descriptor.ts';
import type { SurfaceHostContext } from '../../foundations/src/surface-descriptor.ts';
import { colors, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { useMechaneAppContext } from './mechane-app.tsx';
import { DEFAULT_READ_ERROR_TITLES, renderCanonicalAlertAction, renderCanonicalPageActions } from './page-host.tsx';
import type { PageReadInput } from './workspace-page.tsx';

const styles = stylex.create({
  page: {
    boxSizing: 'border-box',
    minHeight: '100dvh',
    minWidth: 0,
    display: 'grid',
    placeItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    WebkitFontSmoothing: 'antialiased',
  },
  content: {
    width: '100%',
    maxWidth: '420px',
    minWidth: 0,
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: spacing.lg,
  },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minWidth: 0 },
  bodyStack: { display: 'flex', flexDirection: 'column', gap: spacing.md, minWidth: 0 },
  identityBand: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md, minWidth: 0 },
  factList: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: spacing.md,
    margin: 0,
    padding: 0,
    minWidth: 0,
  },
  factItem: { display: 'inline-flex', alignItems: 'baseline', gap: spacing.xs, minWidth: 0 },
  factLabel: { fontSize: typography.captionSize, lineHeight: typography.captionLineHeight, color: colors.muted },
  factValue: {
    margin: 0,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.mediumWeight,
    fontVariantNumeric: 'tabular-nums',
    color: colors.ink,
  },
  propertiesSection: {
    paddingBlockStart: spacing.md,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    minWidth: 0,
  },
  staleBanner: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingBlock: spacing.xs,
    paddingInline: spacing.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.danger,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
  },
  staleMessage: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
  staleIcon: { flexShrink: 0, color: colors.danger },
});

export type FocusSurfaceKind = 'form' | 'reading' | 'detail';

export type FocusPageProps<Data = void, Label extends string = string> = RemovedPageSlots &
  PageReadInput<Data> & {
    readonly title: Value<NoInfer<Data>, string>;
    readonly actions?: Value<NoInfer<Data>, BoundedPageActions<Label>> | undefined;
    readonly status?: Value<NoInfer<Data>, StatusSpec | null> | undefined;
    readonly alert?: Value<NoInfer<Data>, AlertSpec<Label> | null> | undefined;
    readonly body: SingleBody<NoInfer<Data>, FocusSurfaceKind>;
    readonly errorTitle?: string | undefined;
    readonly retryLabel?: string | undefined;
    readonly facts?: never;
    readonly summary?: never;
    readonly properties?: never;
  };

/**
 * Centered single-task page archetype (sign-in, onboarding, short isolated forms).
 * Accepts closed `'form' | 'reading' | 'detail'` surfaces only — never raw `children`.
 */
export function FocusPage<Data = void, Label extends string = string>(props: FocusPageProps<Data, Label>): ReactNode {
  const { title, read, actions, status, alert, body, errorTitle, retryLabel = 'Retry' } = props;
  const id = useId();
  const appContext = useMechaneAppContext();
  const typedRead = read as PageRead<Data> | undefined;
  const isForbidden = typedRead !== undefined && typedRead.status === 'failed' && typedRead.kind === 'forbidden';
  const canRenderReady =
    typedRead === undefined || typedRead.status === 'ready' || (!isForbidden && typedRead.data !== undefined);
  const isColdLoading = typedRead !== undefined && !canRenderReady && typedRead.status === 'pending';
  const isColdFailure = typedRead !== undefined && !canRenderReady && typedRead.status === 'failed';
  const isStaleOrFailed = typedRead !== undefined && canRenderReady && typedRead.status !== 'ready';
  const readyData = (canRenderReady && typedRead !== undefined ? typedRead.data : undefined) as Data;

  const resolvedTitle = !canRenderReady
    ? typeof title === 'string'
      ? title
      : null
    : title !== undefined
      ? resolveValue(title, readyData)
      : null;

  const setAppPageTitle = appContext?.setPageTitle;

  useEffect(() => {
    if (setAppPageTitle === undefined) {
      return;
    }

    setAppPageTitle(resolvedTitle);

    return () => setAppPageTitle(null);
  }, [resolvedTitle, setAppPageTitle]);

  const resolvedActions = !canRenderReady || actions === undefined ? undefined : resolveValue(actions, readyData);
  const resolvedStatus = !canRenderReady || status === undefined ? undefined : resolveValue(status, readyData);
  const resolvedAlert = !canRenderReady || alert === undefined ? undefined : resolveValue(alert, readyData);
  const effectiveFreshness =
    typedRead !== undefined && canRenderReady && typedRead.status === 'pending'
      ? ({ state: 'syncing' } as const)
      : undefined;

  // Runtime compatibility for pre-compiled packages (e.g. identity-ui@0.4.0) that still pass children without body,
  // while keeping all read-state withholding, error/retry, and placeholder boundaries intact.
  const legacyChildren = body === undefined ? (props as { readonly children?: ReactNode }).children : undefined;
  const surfaceRecord = body !== undefined ? resolveSurfaceRecord(body.surface) : null;
  const summaryRecord = body?.summary !== undefined ? resolveSurfaceRecord(body.summary) : null;
  const propertiesRecord = body?.properties !== undefined ? resolveSurfaceRecord(body.properties) : null;
  const host: SurfaceHostContext = { surfaceId: `${id}-focus`, owner: 'page', isTabSoleSurface: false };
  const summaryHost: SurfaceHostContext = { surfaceId: `${id}-focus-summary`, owner: 'page', isTabSoleSurface: false };
  const propertiesHost: SurfaceHostContext = {
    surfaceId: `${id}-focus-properties`,
    owner: 'page',
    isTabSoleSurface: false,
  };

  const renderPlaceholder = (): ReactNode =>
    surfaceRecord === null ? (
      <div data-mechane-placeholder="" {...stylex.props(styles.bodyStack)}>
        <SkeletonText lines={3} />
      </div>
    ) : (
      <div {...stylex.props(styles.bodyStack)}>
        {summaryRecord !== null ? summaryRecord.renderPlaceholder(summaryHost) : null}
        {surfaceRecord.renderPlaceholder(host)}
        {propertiesRecord !== null ? (
          <aside aria-label="Properties" {...stylex.props(styles.propertiesSection)}>
            {propertiesRecord.renderPlaceholder(propertiesHost)}
          </aside>
        ) : null}
      </div>
    );

  const renderReadyBody = (): ReactNode => {
    const visibleStatus =
      resolvedStatus !== undefined &&
      resolvedStatus !== null &&
      (!isStaleOrFailed || resolvedStatus.tone === 'negative' || resolvedStatus.tone === 'warning')
        ? resolvedStatus
        : null;
    const resolvedFacts = (body?.facts ?? [])
      .map((fact) => ({ label: fact.label, value: resolveValue(fact.value, readyData) }))
      .filter((fact) => fact.value !== null && fact.value !== undefined && String(fact.value).trim().length > 0);

    const staleFailure = typedRead !== undefined && canRenderReady && typedRead.status === 'failed' ? typedRead : null;
    const isStaleRetryable = staleFailure !== null && (staleFailure.kind ?? 'retryable') === 'retryable';

    return (
      <div {...stylex.props(styles.bodyStack)}>
        {staleFailure !== null ? (
          <div role="alert" {...stylex.props(styles.staleBanner)}>
            <span {...stylex.props(styles.staleMessage)}>
              <CircleAlert size={14} aria-hidden {...stylex.props(styles.staleIcon)} />
              <span>{staleFailure.message}</span>
            </span>
            {isStaleRetryable && staleFailure.onRetry !== undefined ? (
              <Button variant="outline" density="compact" onClick={() => staleFailure.onRetry?.()}>
                {retryLabel}
              </Button>
            ) : null}
          </div>
        ) : null}
        {visibleStatus !== null || resolvedFacts.length > 0 ? (
          <div data-mechane-identity-band="" {...stylex.props(styles.identityBand)}>
            {visibleStatus !== null ? <Status tone={visibleStatus.tone}>{visibleStatus.label}</Status> : null}
            {resolvedFacts.length > 0 ? (
              <dl data-mechane-fact-list="" {...stylex.props(styles.factList)}>
                {resolvedFacts.map((fact) => (
                  <div key={fact.label} {...stylex.props(styles.factItem)}>
                    <dt {...stylex.props(styles.factLabel)}>{fact.label}</dt>
                    <dd {...stylex.props(styles.factValue)}>{fact.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        ) : null}
        {resolvedAlert !== undefined && resolvedAlert !== null ? (
          <div data-mechane-alert-band="">
            <ActionCallout
              tone={resolvedAlert.tone}
              title={resolvedAlert.title}
              {...(resolvedAlert.message !== undefined && { description: resolvedAlert.message })}
              {...(resolvedAlert.action !== undefined && { action: renderCanonicalAlertAction(resolvedAlert.action) })}
            />
          </div>
        ) : null}
        {summaryRecord !== null ? (
          <div
            data-mechane-block="summary"
            data-mechane-surface-owner="page"
            data-mechane-surface-kind={summaryRecord.kind}
          >
            {summaryRecord.render(readyData, summaryHost)}
          </div>
        ) : null}
        {surfaceRecord !== null ? (
          <div
            data-mechane-block="surface"
            data-mechane-surface-owner="page"
            data-mechane-surface-kind={surfaceRecord.kind}
          >
            {surfaceRecord.render(readyData, host)}
          </div>
        ) : (
          legacyChildren
        )}
        {propertiesRecord !== null ? (
          <aside
            aria-label="Properties"
            data-mechane-surface-owner="page"
            data-mechane-surface-kind={propertiesRecord.kind}
            {...stylex.props(styles.propertiesSection)}
          >
            {propertiesRecord.render(readyData, propertiesHost)}
          </aside>
        ) : null}
      </div>
    );
  };

  let bodyNode: ReactNode;

  if (typedRead === undefined) {
    bodyNode = renderReadyBody();
  } else if (isColdLoading) {
    bodyNode = (
      <AsyncRegion
        label={resolvedTitle ?? 'Focus'}
        state="pending"
        readState="cold"
        resourceKey={typedRead.resourceKey}
        placeholder={renderPlaceholder()}
      />
    );
  } else if (isColdFailure) {
    const failureKind: ReadFailureKind = typedRead.kind ?? 'retryable';
    const resolvedErrorTitle = errorTitle ?? DEFAULT_READ_ERROR_TITLES[failureKind];

    bodyNode = (
      <AsyncRegion
        label={resolvedTitle ?? 'Focus'}
        state="failed"
        readState="failed"
        resourceKey={typedRead.resourceKey}
        placeholder={renderPlaceholder()}
      >
        <EmptyState
          title={resolvedErrorTitle}
          action={
            failureKind === 'retryable' && typedRead.onRetry !== undefined ? (
              <Button variant="outline" density="compact" onClick={() => typedRead.onRetry?.()}>
                {retryLabel}
              </Button>
            ) : undefined
          }
        >
          {typedRead.message}
        </EmptyState>
      </AsyncRegion>
    );
  } else {
    bodyNode = (
      <AsyncRegion
        label={resolvedTitle ?? 'Focus'}
        state="ready"
        isRefreshing={typedRead.status === 'pending'}
        readState={typedRead.status === 'ready' ? 'ready' : 'retained'}
        resourceKey={typedRead.resourceKey}
        placeholder={renderPlaceholder()}
      >
        {renderReadyBody()}
      </AsyncRegion>
    );
  }

  const headerActions = renderCanonicalPageActions({ actions: resolvedActions, freshness: effectiveFreshness });
  const hasHeader = title !== undefined || headerActions !== undefined;

  return (
    <main id="main" tabIndex={-1} data-mechane-page="focus" {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.content)}>
        {hasHeader ? (
          <div {...stylex.props(styles.header)}>
            {title !== undefined ? (
              resolvedTitle === null ? (
                <SkeletonText width="14ch" />
              ) : (
                <Heading>{resolvedTitle}</Heading>
              )
            ) : null}
            {headerActions}
          </div>
        ) : null}
        {bodyNode}
      </div>
    </main>
  );
}
