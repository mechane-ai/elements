import * as stylex from '@stylexjs/stylex';
import { ArrowLeft } from 'lucide-react';
import { Children } from 'react';
import type { ComponentProps, ReactNode, Ref } from 'react';
import { Heading, Muted } from '../../core/src/index.ts';
import { StyledRouteLink } from '../../core/src/route-link.tsx';
import type { FreshnessState } from '../../feedback/src/freshness.tsx';
import type { PageRead } from '../../feedback/src/read-view.tsx';
import { SkeletonText } from '../../feedback/src/skeleton.tsx';
import { conditions } from '../../foundations/src/constants.stylex.ts';
import type {
  AlertSpec,
  BoundedPageActions,
  PageBody,
  RemovedPageSlots,
  StatusSpec,
  Value,
} from '../../foundations/src/page-types.ts';
import type { DocumentSurfaceKind } from '../../foundations/src/surface-descriptor.ts';
import { colors, controls, pageGeometry, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { isCurrentPageClick } from '../../navigation/src/index.ts';
import { frame } from './frame.stylex.ts';
import { PageTitle } from './page-context.tsx';
import { PageHost } from './page-host.tsx';
import type { PageBack } from './page-host.tsx';
import { PageInset } from './page-inset.tsx';
import { PageLayout } from './page-layout.tsx';
import type { PageReadInput } from './workspace-page.tsx';

export type { PageBack as RecordBack };

/**
 * Unified props for `RecordPage` (promoted from `RecordPage.View`).
 * Shares the exact same `title`, `read`, `actions`, `status`, `alert`, `body` grammar as `WorkspacePage`,
 * `CollectionPage`, and `WorkbenchPage`.
 */
export type RecordPageProps<
  Data = void,
  TabId extends string = string,
  Label extends string = string,
> = RemovedPageSlots &
  PageReadInput<Data> & {
    readonly title: Value<NoInfer<Data>, string>;
    readonly back?: PageBack | undefined;
    readonly actions?: Value<NoInfer<Data>, BoundedPageActions<Label>> | undefined;
    readonly status?: Value<NoInfer<Data>, StatusSpec | null> | undefined;
    readonly alert?: Value<NoInfer<Data>, AlertSpec<Label> | null> | undefined;
    readonly body: PageBody<NoInfer<Data>, DocumentSurfaceKind, TabId>;
    readonly freshness?: FreshnessState | undefined;
    readonly errorTitle?: string | undefined;
    readonly retryLabel?: string | undefined;
    readonly scrollRestorationId?: string | undefined;
    readonly facts?: never;
    readonly summary?: never;
    readonly properties?: never;
  };

/**
 * Primary record detail page archetype (runs, entrants, checkpoints, models, matches).
 * Accepts closed `Surface` descriptors with bounded inline `facts` (0–4) and optional `properties` (`detailsSurface`)
 * on single bodies, or `>= 2` tabs with `{ id, label, body }`.
 */
export function RecordPage<Data = void, TabId extends string = string, Label extends string = string>(
  props: RecordPageProps<Data, TabId, Label>,
): ReactNode {
  return (
    <PageHost
      archetype="record"
      title={props.title}
      read={props.read as PageRead<Data> | undefined}
      back={props.back}
      actions={props.actions as Value<Data, BoundedPageActions> | undefined}
      status={props.status}
      alert={props.alert as Value<Data, AlertSpec | null> | undefined}
      body={props.body}
      freshness={props.freshness}
      errorTitle={props.errorTitle}
      retryLabel={props.retryLabel}
      scrollRestorationId={props.scrollRestorationId}
    />
  );
}

/* Internal compound parts kept strictly for `@mechane-ai/elements/unsafe` (`UnsafeRecordPage`). */

const styles = stylex.create({
  pageBody: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0, minHeight: 0 },
  body: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: pageGeometry.sectionGap,
    minWidth: 0,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    WebkitFontSmoothing: 'antialiased',
  },
  breadcrumb: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, minWidth: 0, maxWidth: '100%' },
  breadcrumbSeparator: { color: colors.faint, flexShrink: 0, userSelect: 'none' },
  breadcrumbCurrent: {
    margin: 0,
    fontSize: 'inherit',
    fontWeight: typography.mediumWeight,
    color: colors.ink,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    outlineStyle: 'none',
  },
  toolbarIcon: { display: 'inline-flex', alignItems: 'center', flexShrink: 0, color: colors.muted },
  back: {
    'display': 'inline-flex',
    'alignItems': 'center',
    'gap': spacing.sm,
    'minHeight': controls.coarseTarget,
    'minWidth': 0,
    'maxWidth': '100%',
    'color': colors.ink,
    'textDecorationLine': 'none',
    ':hover': { textDecorationLine: { [conditions.hoverPointer]: 'underline' } },
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: -2,
    },
  },
  breadcrumbBack: {
    'color': colors.muted,
    'flexShrink': 0,
    ':hover': {
      color: { [conditions.hoverPointer]: colors.ink },
      textDecorationLine: { [conditions.hoverPointer]: 'underline' },
    },
  },
  backIcon: { flexShrink: 0 },
  backLabel: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  content: {
    display: 'flex',
    flexDirection: 'column',
    flexBasis: frame.recordContentWidth,
    flexGrow: 1,
    gap: pageGeometry.sectionGap,
    minWidth: 0,
  },
  header: { display: 'grid', gap: spacing.md, minWidth: 0 },
  identity: { display: 'flex', alignItems: 'center', gap: spacing.md, minWidth: 0 },
  icon: { display: 'inline-flex', alignItems: 'center', flexShrink: 0, color: colors.muted },
  title: { margin: 0, minWidth: 0, overflowWrap: 'anywhere', outlineStyle: 'none' },
  meta: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.md,
    rowGap: spacing.xs,
    minWidth: 0,
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
  },
  aside: { flexBasis: frame.recordAsideWidth, flexGrow: 1, minWidth: 0 },
  skeletonLine: { display: 'inline-flex', alignItems: 'center', width: '100%' },
  skeletonBar: {
    display: 'block',
    height: '1em',
    width: '100%',
    borderRadius: radii.sm,
    backgroundColor: colors.canvas,
  },
  titleSkeleton: { maxWidth: '18ch' },
  descriptionSkeleton: { maxWidth: '34ch' },
});

type RecordBackProps = {
  readonly backLabel: string;
  readonly backHref: string;
  readonly onBack?: () => void;
  readonly actions?: ReactNode;
};

export type RecordPageBodyProps = { readonly children: ReactNode };
export type RecordPageInsetProps = { readonly children: ReactNode };
export type RecordPageHeaderProps = {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly meta?: ReactNode;
  readonly icon?: ReactNode;
  readonly titleRef?: Ref<HTMLHeadingElement>;
  readonly isCompact?: boolean;
  readonly isLoading?: boolean | undefined;
  readonly hasDescription?: boolean | undefined;
};
export type RecordPageAsideProps = { readonly children: ReactNode; readonly label?: string };

function RecordBackLink({
  backLabel,
  backHref,
  onBack,
  isBreadcrumb = false,
}: RecordBackProps & { readonly isBreadcrumb?: boolean }): ReactNode {
  return (
    <StyledRouteLink
      href={backHref}
      {...stylex.props(styles.back, isBreadcrumb && styles.breadcrumbBack)}
      onClick={(event) => {
        if (onBack === undefined || event.defaultPrevented || !isCurrentPageClick(event)) {
          return;
        }

        event.preventDefault();
        onBack();
      }}
    >
      <ArrowLeft size={isBreadcrumb ? 14 : 16} aria-hidden {...stylex.props(styles.backIcon)} />
      <span {...stylex.props(styles.backLabel)}>{backLabel}</span>
    </StyledRouteLink>
  );
}

function RecordLayout<Item extends string = string>({
  title,
  icon,
  titleRef,
  isTitleLoading,
  navigation,
  tabs,
  hasTabActionsSlot,
  scrollRestorationId,
  children,
  ...props
}: RecordBackProps & {
  readonly title?: ReactNode;
  readonly icon?: ReactNode;
  readonly titleRef?: Ref<HTMLHeadingElement> | undefined;
  readonly isTitleLoading?: boolean | undefined;
  readonly navigation?: ComponentProps<typeof PageLayout<Item>>['navigation'];
  readonly tabs?: ComponentProps<typeof PageLayout<Item>>['tabs'];
  readonly hasTabActionsSlot?: boolean | undefined;
  readonly scrollRestorationId?: string | undefined;
  readonly children: ReactNode;
}): ReactNode {
  const hasBreadcrumbTitle = isTitleLoading === true || (title !== undefined && title !== null);

  return (
    <PageLayout
      showBreadcrumb
      actions={props.actions}
      title={
        hasBreadcrumbTitle ? (
          <span {...stylex.props(styles.breadcrumb)}>
            <RecordBackLink
              backLabel={props.backLabel}
              backHref={props.backHref}
              {...(props.onBack !== undefined && { onBack: props.onBack })}
              isBreadcrumb
            />
            <span aria-hidden {...stylex.props(styles.breadcrumbSeparator)}>
              /
            </span>
            {icon !== undefined && !isTitleLoading && (
              <span aria-hidden {...stylex.props(styles.toolbarIcon)}>
                {icon}
              </span>
            )}
            {isTitleLoading ? (
              <span {...stylex.props(styles.breadcrumbCurrent)}>
                <SkeletonText width="16ch" />
              </span>
            ) : (
              <PageTitle
                {...(titleRef !== undefined && { ref: titleRef })}
                tabIndex={-1}
                aria-current="page"
                {...stylex.props(styles.breadcrumbCurrent)}
              >
                {title}
              </PageTitle>
            )}
          </span>
        ) : (
          <RecordBackLink {...props} />
        )
      }
      navigation={navigation}
      tabs={tabs}
      {...(hasTabActionsSlot !== undefined && { hasTabActionsSlot })}
      {...(scrollRestorationId !== undefined && { scrollRestorationId })}
    >
      <div data-mechane-page="record" {...stylex.props(styles.pageBody)}>
        {children}
      </div>
    </PageLayout>
  );
}

function RecordPageBody({ children }: RecordPageBodyProps): ReactNode {
  return (
    <PageInset>
      <div {...stylex.props(styles.body)}>{children}</div>
    </PageInset>
  );
}

function RecordPageInset({ children }: RecordPageInsetProps): ReactNode {
  return <div {...stylex.props(styles.content)}>{children}</div>;
}

function RecordPageHeader({
  title,
  description,
  meta,
  icon,
  titleRef,
  isCompact = false,
  isLoading = false,
  hasDescription = false,
}: RecordPageHeaderProps): ReactNode {
  const hasMeta = Children.toArray(meta).length > 0;
  const shouldShowDescription = isLoading
    ? hasDescription || (description !== undefined && description !== null)
    : description !== undefined && description !== null;

  return (
    <header {...stylex.props(styles.header)}>
      <div {...stylex.props(styles.identity)}>
        {icon !== undefined && icon !== null && (
          <span aria-hidden {...stylex.props(styles.icon)}>
            {icon}
          </span>
        )}
        {isLoading ? (
          <Heading isCompact={isCompact} aria-hidden {...stylex.props(styles.title)}>
            <span {...stylex.props(styles.skeletonLine, styles.titleSkeleton)}>
              <span {...stylex.props(styles.skeletonBar)} />
            </span>
          </Heading>
        ) : (
          <PageTitle
            render={<Heading isCompact={isCompact} />}
            ref={titleRef}
            tabIndex={-1}
            {...stylex.props(styles.title)}
          >
            {title}
          </PageTitle>
        )}
      </div>
      {hasMeta && <div {...stylex.props(styles.meta)}>{meta}</div>}
      {shouldShowDescription && (
        <Muted aria-hidden={isLoading ? true : undefined}>
          {isLoading ? (
            <span {...stylex.props(styles.skeletonLine, styles.descriptionSkeleton)}>
              <span {...stylex.props(styles.skeletonBar)} />
            </span>
          ) : (
            description
          )}
        </Muted>
      )}
    </header>
  );
}

function RecordPageAside({ children, label = 'Properties' }: RecordPageAsideProps): ReactNode {
  return (
    <aside aria-label={label} {...stylex.props(styles.aside)}>
      {children}
    </aside>
  );
}

/** Internal compound parts exported only via `@mechane-ai/elements/unsafe` (`UnsafeRecordPage`). */
export const RecordPageParts = {
  Layout: RecordLayout,
  Body: RecordPageBody,
  Content: RecordPageInset,
  Header: RecordPageHeader,
  Aside: RecordPageAside,
};
