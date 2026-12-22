import * as stylex from '@stylexjs/stylex';
import { ArrowLeft, ArrowUpRight, Check, ChevronDown, CircleAlert, Ellipsis } from 'lucide-react';
import { Fragment, useEffect, useId, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ActionButton } from '../../core/src/actions.tsx';
import { CopyButton } from '../../core/src/copy-value.tsx';
import { ActionCallout, Button, MutationButton, RouteLink, Status, Text } from '../../core/src/index.ts';
import { StyledRouteLink } from '../../core/src/route-link.tsx';
import { AsyncRegion, PendingChrome } from '../../feedback/src/async-region.tsx';
import { EmptyState } from '../../feedback/src/feedback.tsx';
import { Freshness } from '../../feedback/src/freshness.tsx';
import type { FreshnessState } from '../../feedback/src/freshness.tsx';
import type { PageRead, ReadFailureKind } from '../../feedback/src/read-view.tsx';
import { SkeletonText } from '../../feedback/src/skeleton.tsx';
import type { Action, ActionEmphasis } from '../../foundations/src/action.ts';
import { conditions } from '../../foundations/src/constants.stylex.ts';
import { resolveFacts, resolveValue } from '../../foundations/src/page-types.ts';
import type {
  AlertSpec,
  BoundedPageActions,
  BoundedViewTools,
  CanonicalPageAction,
  Fact,
  PageActionMenuItem,
  PageBody,
  ResolvedFact,
  SemanticTone,
  SingleBody,
  StatusSpec,
  Value,
  ViewTool,
} from '../../foundations/src/page-types.ts';
import { resolveSurfaceRecord } from '../../foundations/src/surface-descriptor.ts';
import type { SurfaceBleed, SurfaceHostContext, SurfaceKind } from '../../foundations/src/surface-descriptor.ts';
import { useTabBarActionsSlot } from '../../foundations/src/tab-bar-actions-context.tsx';
import { ChartHeaderOwnerContext, TabSoleSurfaceContext } from '../../foundations/src/tab-sole-surface-context.tsx';
import { colors, controls, pageGeometry, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { isCurrentPageClick } from '../../navigation/src/index.ts';
import type { PageNavigationItem } from '../../navigation/src/index.ts';
import { Menu } from '../../overlays/src/index.ts';
import { frame } from './frame.stylex.ts';
import { useMechaneAppContext } from './mechane-app.tsx';
import { PageTitle } from './page-context.tsx';
import { PageInset } from './page-inset.tsx';
import { PageLayout } from './page-layout.tsx';
import { ReadingColumn } from './reading-column.tsx';

const styles = stylex.create({
  pageBody: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0, minHeight: 0 },
  tabPanel: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0, minHeight: 0, paddingTop: 0 },
  actions: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, flexShrink: 0 },
  tabToolsInline: {
    display: { 'default': 'inline-flex', '@container tab-bar (max-width: 560px)': 'none' },
    alignItems: 'center',
    gap: spacing.xs,
  },
  tabToolsCompact: {
    display: { 'default': 'none', '@container tab-bar (max-width: 560px)': 'inline-flex' },
    alignItems: 'center',
    gap: spacing.xs,
  },
  actionButtonContent: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs },
  iconButtonWrap: { position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
  iconIndicatorDot: {
    position: 'absolute',
    insetBlockStart: '-2px',
    insetInlineEnd: '-3px',
    width: '6px',
    height: '6px',
    borderRadius: '9999px',
    backgroundColor: colors.accent,
    pointerEvents: 'none',
  },
  pressedIcon: { color: colors.ink },
  menuItemRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    width: '100%',
    minWidth: '160px',
  },
  menuItemLeading: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
  menuItemCheckSlot: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '14px',
    flexShrink: 0,
    color: colors.ink,
  },
  menuItemMeta: {
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    color: colors.muted,
    flexShrink: 0,
  },
  viewNote: {
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    color: colors.muted,
    paddingInline: spacing.xs,
    whiteSpace: 'nowrap',
  },
  identityStatus: {
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    color: colors.muted,
    marginInlineStart: spacing.sm,
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  breadcrumb: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, minWidth: 0, maxWidth: '100%' },
  breadcrumbLink: {
    'display': 'inline-flex',
    'alignItems': 'center',
    'gap': spacing.xs,
    'minHeight': controls.coarseTarget,
    'color': colors.muted,
    'flexShrink': 0,
    'textDecorationLine': 'none',
    ':hover': {
      color: { [conditions.hoverPointer]: colors.ink },
      textDecorationLine: { [conditions.hoverPointer]: 'underline' },
    },
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: -2,
    },
  },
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
  identityBand: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.lg,
    paddingBlock: spacing.md,
    paddingInline: pageGeometry.inset,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: colors.surface,
  },
  factList: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: spacing.lg,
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
  factToneNeutral: { color: colors.ink },
  factTonePositive: { color: colors.accent },
  factToneWarning: { color: colors.warning },
  factToneNegative: { color: colors.danger },
  alertBand: { paddingBlock: spacing.md, paddingInline: pageGeometry.inset },
  summaryBand: {
    paddingBlock: spacing.md,
    paddingInline: pageGeometry.inset,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: colors.surface,
    minWidth: 0,
  },
  staleBanner: {
    display: 'flex',
    flexWrap: 'wrap',
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingBlock: spacing.xs,
    paddingInline: pageGeometry.inset,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.danger,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
  },
  staleMessage: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
  staleIcon: { flexShrink: 0, color: colors.danger },
  splitLayout: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    flex: '1 1 auto',
    minWidth: 0,
    minHeight: 0,
  },
  primaryColumn: {
    display: 'flex',
    flexDirection: 'column',
    flexBasis: frame.recordContentWidth,
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
  },
  propertiesColumn: {
    flexBasis: '280px',
    flexGrow: 0,
    flexShrink: 0,
    minWidth: 0,
    borderInlineStartWidth: 1,
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: colors.line,
    padding: pageGeometry.inset,
  },
  readingWrapper: { paddingBlock: pageGeometry.inset, paddingInline: pageGeometry.inset },
  emptyCenter: {
    display: 'flex',
    flex: '1 1 auto',
    alignItems: 'center',
    justifyContent: 'center',
    padding: pageGeometry.inset,
  },
  alertCard: { borderRadius: radii.sm },
});

const FORBIDDEN_REFRESH_WORDS: ReadonlySet<string> = new Set(['refresh', 'reload', 'refetch']);
const REFRESH_MODIFIERS: ReadonlySet<string> = new Set(['force', 'manual', 'hard', 'full', 'auto', 'quick', 'now']);
const REFRESH_LABEL_WORDS_MAX = 3;

export const DEFAULT_READ_ERROR_TITLES: Record<ReadFailureKind, string> = {
  'retryable': 'Could not load data',
  'forbidden': 'Access denied',
  'not-found': 'Not found',
  'unavailable': 'Unavailable',
};

function normalizeRefreshWord(word: string): string {
  return word.replaceAll('-', '').replaceAll(/[^a-z0-9]/g, '');
}

function isForbiddenRefreshLabel(label: string): boolean {
  const words = label
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map(normalizeRefreshWord)
    .filter((word) => word.length > 0);

  if (words.length === 0 || words.length > REFRESH_LABEL_WORDS_MAX) {
    return false;
  }

  const first = words[0] ?? '';

  if (FORBIDDEN_REFRESH_WORDS.has(first)) {
    return true;
  }

  const hasForbiddenVerb = words.some((word) => FORBIDDEN_REFRESH_WORDS.has(word));
  const hasModifier = words.some((word) => REFRESH_MODIFIERS.has(word));

  return hasForbiddenVerb && hasModifier;
}

function assertNotRefreshAction(action: CanonicalPageAction): void {
  if (isForbiddenRefreshLabel(action.label)) {
    throw new Error(
      `Page action "${action.label}" looks like a manual Refresh button. Live data updates automatically; show Retry only inside an inline failure state.`,
    );
  }

  if (action.kind === 'menu') {
    for (const item of action.items) {
      if (isForbiddenRefreshLabel(item.label)) {
        throw new Error(
          `Page action menu item "${item.label}" looks like a manual Refresh button. Live data updates automatically; show Retry only inside an inline failure state.`,
        );
      }
    }
  }
}

function resolveButtonVariant(
  emphasis: ActionEmphasis | undefined,
  isPrimary: boolean | undefined,
): 'ghost' | 'outline' | 'solid' {
  if (emphasis === 'quiet') return 'ghost';
  if (emphasis === 'primary') return 'solid';
  if (emphasis === 'outline') return 'outline';
  return isPrimary === true ? 'solid' : 'outline';
}

function renderSingleAction(action: CanonicalPageAction): ReactNode {
  assertNotRefreshAction(action);

  if (action.kind === 'navigation') {
    const navAction = action;
    const isExternal = navAction.isExternal === true;

    function handleClick(event: MouseEvent<HTMLAnchorElement>): void {
      const isNotPlainClick = event.defaultPrevented || !isCurrentPageClick(event);

      if (navAction.onNavigate === undefined || isExternal || isNotPlainClick) {
        return;
      }

      event.preventDefault();
      navAction.onNavigate();
    }

    return (
      <ActionButton
        data-mechane-page-action=""
        data-mechane-action-appearance="button"
        variant={resolveButtonVariant(navAction.emphasis, false)}
        density="compact"
        render={
          <RouteLink
            href={navAction.href}
            {...(isExternal && { target: '_blank', rel: 'noreferrer' })}
            onClick={handleClick}
          />
        }
      >
        <span {...stylex.props(styles.actionButtonContent)}>
          {navAction.icon}
          <span>{navAction.label}</span>
          {isExternal ? <ArrowUpRight size={14} aria-hidden /> : null}
        </span>
      </ActionButton>
    );
  }

  if (action.kind === 'copy') {
    return (
      <CopyButton
        display="action"
        data-mechane-page-action=""
        render={<Button variant={resolveButtonVariant(action.emphasis, false)} density="compact" />}
        value={action.value}
        label={action.label}
        {...(action.copiedLabel !== undefined && { copiedLabel: action.copiedLabel })}
      />
    );
  }

  if (action.kind === 'menu') {
    const isIcon = action.presentation === 'icon';
    const triggerVariant =
      action.emphasis === 'quiet' || (isIcon && action.emphasis === undefined) ? 'ghost' : 'outline';
    const hasSelectedColumn = action.items.some((item) => item.isSelected !== undefined);

    return (
      <Menu.Root>
        <Menu.Trigger
          render={
            <Button
              data-mechane-page-action=""
              variant={triggerVariant}
              density="compact"
              {...(isIcon && { 'aria-label': action.label, 'title': action.label })}
              {...(action.isDisabled !== undefined && { disabled: action.isDisabled })}
            />
          }
        >
          {isIcon ? (
            <Ellipsis size={16} aria-hidden />
          ) : (
            <span {...stylex.props(styles.actionButtonContent)}>
              <span>{action.label}</span>
              <ChevronDown size={14} aria-hidden />
            </span>
          )}
        </Menu.Trigger>
        <Menu.Popup align="end">
          {action.items.map((item) => (
            <Fragment key={item.id}>
              {item.separatorBefore ? <Menu.Separator /> : null}
              <Menu.Item
                {...(item.isDisabled !== undefined && { disabled: item.isDisabled })}
                onSelect={() => item.onSelect()}
              >
                {hasSelectedColumn || item.meta !== undefined ? (
                  <span {...stylex.props(styles.menuItemRow)}>
                    <span {...stylex.props(styles.menuItemLeading)}>
                      {hasSelectedColumn ? (
                        <span {...stylex.props(styles.menuItemCheckSlot)}>
                          {item.isSelected ? <Check size={13} aria-hidden /> : null}
                        </span>
                      ) : null}
                      <span>{item.label}</span>
                    </span>
                    {item.meta !== undefined ? <span {...stylex.props(styles.menuItemMeta)}>{item.meta}</span> : null}
                  </span>
                ) : (
                  item.label
                )}
              </Menu.Item>
            </Fragment>
          ))}
        </Menu.Popup>
      </Menu.Root>
    );
  }

  if (action.kind === 'mutate') {
    const consequenceProps =
      action.consequence === 'destructive'
        ? { consequence: 'destructive' as const, confirm: action.confirm }
        : {
            ...(action.consequence !== undefined && { consequence: action.consequence }),
            ...(action.confirm !== undefined && { confirm: action.confirm }),
          };

    return (
      <MutationButton
        data-mechane-page-action=""
        density="compact"
        variant={resolveButtonVariant(action.emphasis, action.isPrimary)}
        tone={action.consequence === 'destructive' ? 'negative' : 'default'}
        label={action.label}
        onRun={action.onRun}
        {...(action.icon !== undefined && { icon: action.icon })}
        {...(action.isDisabled !== undefined && { disabled: action.isDisabled })}
        {...consequenceProps}
        {...(action.successToast !== undefined && { successToast: action.successToast })}
        {...(action.errorTitle !== undefined && { errorTitle: action.errorTitle })}
      />
    );
  }

  const isIcon = action.presentation === 'icon';
  const localVariant =
    action.emphasis !== undefined
      ? resolveButtonVariant(action.emphasis, action.isPrimary)
      : isIcon
        ? 'ghost'
        : resolveButtonVariant(undefined, action.isPrimary);

  return (
    <Button
      data-mechane-page-action=""
      variant={action.isPressed === true && isIcon ? 'outline' : localVariant}
      density="compact"
      {...(isIcon && { 'aria-label': action.label, 'title': action.label })}
      {...(action.isPressed !== undefined && { 'aria-pressed': action.isPressed })}
      {...(action.isDisabled !== undefined && { disabled: action.isDisabled })}
      onClick={() => action.onAction()}
    >
      {isIcon ? (
        <span {...stylex.props(styles.iconButtonWrap, action.isPressed === true && styles.pressedIcon)}>
          {action.icon}
          {action.hasIndicator ? <span aria-hidden {...stylex.props(styles.iconIndicatorDot)} /> : null}
        </span>
      ) : (
        <span {...stylex.props(styles.actionButtonContent)}>
          {action.icon}
          <span>{action.label}</span>
        </span>
      )}
    </Button>
  );
}

function renderViewTool(tool: ViewTool): ReactNode {
  if (tool.kind === 'note') {
    return (
      <span role="status" {...stylex.props(styles.viewNote)}>
        {tool.label}
      </span>
    );
  }

  return renderSingleAction(tool);
}

export function isPinnedTabTool(tool: ViewTool): boolean {
  if (tool.kind === 'mutate' || tool.kind === 'copy') {
    return true;
  }
  if (tool.kind === 'local') {
    return tool.presentation === 'icon' || tool.emphasis === 'primary' || tool.isPrimary === true;
  }
  if (tool.kind === 'menu') {
    return tool.presentation === 'icon';
  }
  return false;
}

export function buildCompactOverflowItems(tools: ReadonlyArray<ViewTool>): ReadonlyArray<PageActionMenuItem> {
  const items: PageActionMenuItem[] = [];
  let needsSeparator = false;

  for (let index = 0; index < tools.length; index += 1) {
    const tool = tools[index];
    if (tool === undefined) continue;

    if (tool.kind === 'note') {
      items.push({
        id: `compact-note-${index}`,
        label: tool.label,
        isDisabled: true,
        separatorBefore: needsSeparator,
        onSelect: () => {},
      });
      needsSeparator = true;
      continue;
    }

    if (tool.kind === 'menu') {
      tool.items.forEach((menuItem, itemIndex) => {
        const isDisabled = tool.isDisabled === true || menuItem.isDisabled === true;
        items.push({
          ...menuItem,
          id: `compact-menu-${index}-${menuItem.id}`,
          ...(isDisabled && { isDisabled: true }),
          separatorBefore: itemIndex === 0 ? needsSeparator || menuItem.separatorBefore : menuItem.separatorBefore,
        });
      });
      needsSeparator = tool.items.length > 0;
      continue;
    }

    if (tool.kind === 'local') {
      items.push({
        id: `compact-local-${index}`,
        label: tool.label,
        isDisabled: tool.isDisabled,
        separatorBefore: needsSeparator,
        onSelect: () => tool.onAction(),
      });
      needsSeparator = false;
      continue;
    }

    if (tool.kind === 'navigation') {
      items.push({
        id: `compact-nav-${index}`,
        label: tool.label,
        separatorBefore: needsSeparator,
        onSelect: () => {
          if (tool.onNavigate !== undefined) {
            tool.onNavigate();
          } else if (typeof window !== 'undefined') {
            window.location.assign(tool.href);
          }
        },
      });
      needsSeparator = false;
    }
  }

  return items;
}

function TabBarToolsPortal({ tools }: { readonly tools: BoundedViewTools | undefined }): ReactNode {
  const slot = useTabBarActionsSlot();

  if (slot === null || tools === undefined || tools.length === 0) {
    return null;
  }

  const collapsibleTools = tools.filter((tool) => !isPinnedTabTool(tool));
  const pinnedTools = tools.filter((tool) => isPinnedTabTool(tool));
  const compactItems = collapsibleTools.length > 0 ? buildCompactOverflowItems(collapsibleTools) : [];

  return createPortal(
    <div data-mechane-view-tools="" {...stylex.props(styles.actions)}>
      {collapsibleTools.length > 0 ? (
        <>
          <div {...stylex.props(styles.tabToolsInline)}>
            {collapsibleTools.map((item, index) => (
              <Fragment key={`inline-${item.kind}-${index}`}>{renderViewTool(item)}</Fragment>
            ))}
          </div>
          {compactItems.length > 0 ? (
            <div {...stylex.props(styles.tabToolsCompact)}>
              {renderSingleAction({
                kind: 'menu',
                label: 'View options',
                presentation: 'icon',
                emphasis: 'quiet',
                items: compactItems,
              })}
            </div>
          ) : null}
        </>
      ) : null}
      {pinnedTools.map((item, index) => (
        <Fragment key={`pinned-${item.kind}-${index}`}>{renderViewTool(item)}</Fragment>
      ))}
    </div>,
    slot,
  );
}

/** Renders the bounded toolbar action list and optional quiet freshness indicator. */
export function renderCanonicalPageActions({
  actions,
  tools,
  freshness,
}: {
  readonly actions?: BoundedPageActions | undefined;
  readonly tools?: BoundedViewTools | undefined;
  readonly freshness?: FreshnessState | undefined;
}): ReactNode {
  const list = actions ?? [];
  const toolList = tools ?? [];

  if (list.length === 0 && toolList.length === 0 && freshness === undefined) {
    return undefined;
  }

  if (toolList.length === 0) {
    return (
      <div {...stylex.props(styles.actions)}>
        {freshness !== undefined && <Freshness state={freshness} />}
        {list.map((item, index) => (
          <Fragment key={`${item.kind}-${index}`}>{renderSingleAction(item)}</Fragment>
        ))}
      </div>
    );
  }

  return (
    <div {...stylex.props(styles.actions)}>
      {freshness !== undefined && <Freshness state={freshness} />}
      <span data-mechane-view-tools="" {...stylex.props(styles.actions)}>
        {toolList.map((item, index) => (
          <Fragment key={`tool-${item.kind}-${index}`}>{renderViewTool(item)}</Fragment>
        ))}
      </span>
      {list.map((item, index) => (
        <Fragment key={`${item.kind}-${index}`}>{renderSingleAction(item)}</Fragment>
      ))}
    </div>
  );
}

/** Wraps a rendered surface in the bleed geometry owned by its surface family. */
export function wrapSurfaceBleed(node: ReactNode, bleed: SurfaceBleed): ReactNode {
  if (bleed === 'full') {
    return node;
  }

  if (bleed === 'reading') {
    return (
      <div {...stylex.props(styles.readingWrapper)}>
        <ReadingColumn>{node}</ReadingColumn>
      </div>
    );
  }

  return <PageInset>{node}</PageInset>;
}

/** Breadcrumb segment for hierarchical workspace titles. */
export type PageBreadcrumb = {
  readonly label: string;
  readonly href?: string | undefined;
  readonly onNavigate?: (() => void) | undefined;
};

/** Back destination for `RecordPage` and `WorkbenchPage`. */
export type PageBack = { readonly label: string; readonly href: string; readonly onBack?: (() => void) | undefined };

export type PageHostProps<Data, Kind extends SurfaceKind, TabId extends string = string> = {
  readonly archetype: 'workspace' | 'record' | 'collection' | 'workbench';
  readonly title: Value<Data, string>;
  readonly identityStatus?: Value<Data, string | null> | undefined;
  readonly titleOwnership?: 'toolbar' | 'document' | undefined;
  readonly read?: PageRead<Data> | undefined;
  readonly actions?: Value<Data, BoundedPageActions> | undefined;
  readonly status?: Value<Data, StatusSpec | null> | undefined;
  readonly alert?: Value<Data, AlertSpec | null> | undefined;
  readonly body: PageBody<Data, Kind, TabId>;
  readonly back?: PageBack | undefined;
  readonly breadcrumbs?: ReadonlyArray<PageBreadcrumb> | undefined;
  readonly freshness?: FreshnessState | undefined;
  readonly errorTitle?: string | undefined;
  readonly retryLabel?: string | undefined;
  readonly scrollRestorationId?: string | undefined;
};

const factToneStyles = {
  neutral: styles.factToneNeutral,
  positive: styles.factTonePositive,
  warning: styles.factToneWarning,
  negative: styles.factToneNegative,
} satisfies Record<SemanticTone, stylex.StyleXStyles>;

/** Renders a semantic definition list of resolved inline facts with optional tone coloring. */
export function renderFactList(facts: ReadonlyArray<ResolvedFact>): ReactNode {
  if (facts.length === 0) {
    return null;
  }

  return (
    <dl data-mechane-fact-list="" {...stylex.props(styles.factList)}>
      {facts.map((fact) => (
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
  );
}

function renderIdentityPlaceholder(hasStatus: boolean, factCount: number): ReactNode {
  if (!hasStatus && factCount === 0) {
    return null;
  }

  return (
    <div data-mechane-identity-band="" {...stylex.props(styles.identityBand, styles.factValue)}>
      {hasStatus && <SkeletonText width={96} />}
      {factCount > 0 && (
        <div {...stylex.props(styles.factList)}>
          {Array.from({ length: factCount }, (_, index) => (
            <SkeletonText key={index} width={index === 0 ? 112 : 56} />
          ))}
        </div>
      )}
    </div>
  );
}

function renderIdentityBand<Data>(
  status: StatusSpec | null | undefined,
  facts: ReadonlyArray<Fact<Data>> | undefined,
  data: Data,
  isStaleOrFailed: boolean,
): ReactNode {
  // Withhold fresh positive/neutral status claims while retained read data is stale or failing.
  const visibleStatus =
    status !== undefined &&
    status !== null &&
    (!isStaleOrFailed || status.tone === 'negative' || status.tone === 'warning')
      ? status
      : null;

  const resolvedFacts = resolveFacts(facts, data);

  if (visibleStatus === null && resolvedFacts.length === 0) {
    return null;
  }

  return (
    <div data-mechane-identity-band="" {...stylex.props(styles.identityBand)}>
      {visibleStatus !== null ? <Status tone={visibleStatus.tone}>{visibleStatus.label}</Status> : null}
      {renderFactList(resolvedFacts)}
    </div>
  );
}

export function renderCanonicalAlertAction(action: Action | undefined): ReactNode {
  if (action === undefined) {
    return undefined;
  }

  return renderSingleAction(action);
}

function renderSingleBodyContent<Data, Kind extends SurfaceKind>({
  single,
  data,
  isColdLoading,
  isStaleOrFailed,
  status,
  alert,
  owner,
  surfaceId,
  tabHeadingId,
}: {
  readonly single: SingleBody<Data, Kind>;
  readonly data: Data | undefined;
  readonly isColdLoading: boolean;
  readonly isStaleOrFailed: boolean;
  readonly status: Value<Data, StatusSpec | null> | undefined;
  readonly alert: AlertSpec | null | undefined;
  readonly owner: 'page' | 'tab';
  readonly surfaceId: string;
  readonly tabHeadingId?: string | undefined;
}): ReactNode {
  const surfaceRecord = resolveSurfaceRecord(single.surface);
  const summaryRecord = single.summary !== undefined ? resolveSurfaceRecord(single.summary) : null;
  const propertiesRecord = single.properties !== undefined ? resolveSurfaceRecord(single.properties) : null;
  const resolvedStatus = isColdLoading || status === undefined ? undefined : resolveValue(status, data as Data);
  const hasStatus = (isColdLoading ? status : resolvedStatus) != null;
  const factCount = single.facts?.length ?? 0;
  const hasIdentityAboveSurface = hasStatus || factCount > 0 || summaryRecord !== null;
  const isTabSoleSurface = owner === 'tab' && !hasIdentityAboveSurface && propertiesRecord === null;

  const hostContext: SurfaceHostContext = {
    surfaceId,
    owner,
    ...(tabHeadingId !== undefined && { headingId: tabHeadingId }),
    isTabSoleSurface,
  };

  const chartHeaderOwner =
    isTabSoleSurface && tabHeadingId !== undefined
      ? ({ kind: 'host', surfaceId, headingId: tabHeadingId } as const)
      : ({ kind: 'self' } as const);

  const surfaceNode = isColdLoading
    ? surfaceRecord.renderPlaceholder(hostContext)
    : surfaceRecord.render(data as Data, hostContext);

  const wrappedSurface = (
    <ChartHeaderOwnerContext value={chartHeaderOwner}>
      <TabSoleSurfaceContext value={isTabSoleSurface}>
        <div
          data-mechane-block="surface"
          data-mechane-surface-owner={owner}
          data-mechane-surface-kind={surfaceRecord.kind}
          data-mechane-bleed={surfaceRecord.bleed}
          {...stylex.props(styles.pageBody)}
        >
          {wrapSurfaceBleed(surfaceNode, surfaceRecord.bleed)}
        </div>
      </TabSoleSurfaceContext>
    </ChartHeaderOwnerContext>
  );

  const identityNode = isColdLoading
    ? renderIdentityPlaceholder(hasStatus, factCount)
    : renderIdentityBand(resolvedStatus, single.facts, data as Data, isStaleOrFailed);
  const alertNode =
    !isColdLoading && alert !== undefined && alert !== null ? (
      <div data-mechane-alert-band="" {...stylex.props(styles.alertBand)}>
        <ActionCallout
          tone={alert.tone}
          title={alert.title}
          {...(alert.message !== undefined && { description: alert.message })}
          {...(alert.action !== undefined && { action: renderCanonicalAlertAction(alert.action) })}
        />
      </div>
    ) : null;

  const summaryHost: SurfaceHostContext = { surfaceId: `${surfaceId}-summary`, owner, isTabSoleSurface: false };
  const summaryNode =
    summaryRecord !== null ? (
      <div
        data-mechane-block={isColdLoading ? 'surface' : 'summary'}
        data-mechane-surface-owner={owner}
        data-mechane-surface-kind={summaryRecord.kind}
        {...stylex.props(styles.summaryBand)}
      >
        {isColdLoading ? summaryRecord.renderPlaceholder(summaryHost) : summaryRecord.render(data as Data, summaryHost)}
      </div>
    ) : null;

  if (propertiesRecord === null) {
    return (
      <div {...stylex.props(styles.pageBody)}>
        {identityNode}
        {alertNode}
        {summaryNode}
        {wrappedSurface}
      </div>
    );
  }

  const propertiesHost: SurfaceHostContext = { surfaceId: `${surfaceId}-properties`, owner, isTabSoleSurface: false };

  const propertiesNode = isColdLoading
    ? propertiesRecord.renderPlaceholder(propertiesHost)
    : propertiesRecord.render(data as Data, propertiesHost);

  return (
    <div {...stylex.props(styles.pageBody)}>
      {identityNode}
      {alertNode}
      {summaryNode}
      <div {...stylex.props(styles.splitLayout)}>
        <div data-mechane-primary-column="" {...stylex.props(styles.primaryColumn)}>
          {wrappedSurface}
        </div>
        <aside
          aria-label="Properties"
          data-mechane-surface-owner={owner}
          data-mechane-surface-kind={propertiesRecord.kind}
          {...stylex.props(styles.propertiesColumn)}
        >
          {propertiesNode}
        </aside>
      </div>
    </div>
  );
}

/**
 * Unified page host backing `WorkspacePage`, `RecordPage`, `CollectionPage`, and `WorkbenchPage`.
 * Owns toolbar chrome, tabs, read-state transitions, geometry-matched auto-placeholders, and surface ownership markers.
 */
export function PageHost<Data, Kind extends SurfaceKind, TabId extends string = string>({
  archetype,
  title,
  identityStatus,
  titleOwnership = 'toolbar',
  read,
  actions,
  status,
  alert,
  body,
  back,
  breadcrumbs,
  freshness,
  errorTitle,
  retryLabel = 'Retry',
  scrollRestorationId,
}: PageHostProps<Data, Kind, TabId>): ReactNode {
  const baseId = useId();
  const appContext = useMechaneAppContext();
  const initialLocalTab = body.kind === 'tabs' ? (body.defaultSelectedId ?? body.tabs[0].id) : undefined;
  const [uncontrolledTab, setUncontrolledTab] = useState<TabId | undefined>(initialLocalTab);

  const isForbidden = read !== undefined && read.status === 'failed' && read.kind === 'forbidden';
  const canRenderReady = read === undefined || read.status === 'ready' || (!isForbidden && read.data !== undefined);
  const isColdLoading = read !== undefined && !canRenderReady && read.status === 'pending';
  const isColdFailure = read !== undefined && !canRenderReady && read.status === 'failed';
  const isStaleOrFailed = read !== undefined && canRenderReady && read.status !== 'ready';
  const readyData = (canRenderReady && read !== undefined ? read.data : undefined) as Data;

  const resolvedTitle = canRenderReady
    ? resolveValue(title, readyData)
    : typeof title === 'string'
      ? title
      : isColdFailure
        ? (errorTitle ?? DEFAULT_READ_ERROR_TITLES[read.kind ?? 'retryable'])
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
  const resolvedIdentityStatus =
    !canRenderReady || identityStatus === undefined ? undefined : resolveValue(identityStatus, readyData);
  const resolvedAlert = !canRenderReady || alert === undefined ? undefined : resolveValue(alert, readyData);

  const activeSingleBody =
    body.kind === 'single'
      ? body
      : body.kind === 'route-tabs'
        ? body.body
        : (body.tabs.find((tab) => tab.id === (body.selectedId ?? uncontrolledTab ?? body.tabs[0].id)) ?? body.tabs[0])
            .body;
  const resolvedBodyTools =
    !canRenderReady || activeSingleBody.tools === undefined
      ? undefined
      : resolveValue(activeSingleBody.tools, readyData);

  const headerActions = renderCanonicalPageActions({
    actions: resolvedActions,
    tools: body.kind === 'single' ? resolvedBodyTools : undefined,
    freshness,
  });

  const renderBreadcrumbCurrentTitle = (label: string): ReactNode =>
    titleOwnership === 'document' ? (
      <span aria-current="page" {...stylex.props(styles.breadcrumbCurrent)}>
        {label}
      </span>
    ) : (
      <PageTitle tabIndex={-1} aria-current="page" {...stylex.props(styles.breadcrumbCurrent)}>
        {label}
      </PageTitle>
    );

  const identityStatusNode =
    resolvedIdentityStatus !== undefined &&
    resolvedIdentityStatus !== null &&
    resolvedIdentityStatus.trim().length > 0 ? (
      <span data-mechane-identity-status="" {...stylex.props(styles.identityStatus)}>
        {resolvedIdentityStatus}
      </span>
    ) : null;

  const renderToolbarTitle = (): ReactNode => {
    if (back !== undefined) {
      return (
        <span {...stylex.props(styles.breadcrumb)}>
          <StyledRouteLink
            href={back.href}
            {...stylex.props(styles.breadcrumbLink)}
            onClick={(event) => {
              if (back.onBack === undefined || event.defaultPrevented || !isCurrentPageClick(event)) {
                return;
              }

              event.preventDefault();
              back.onBack();
            }}
          >
            <ArrowLeft size={14} aria-hidden />
            <span>{back.label}</span>
          </StyledRouteLink>
          <span aria-hidden {...stylex.props(styles.breadcrumbSeparator)}>
            /
          </span>
          {resolvedTitle === null ? (
            <span {...stylex.props(styles.breadcrumbCurrent)}>
              <PendingChrome>
                <SkeletonText width="16ch" />
              </PendingChrome>
            </span>
          ) : (
            renderBreadcrumbCurrentTitle(resolvedTitle)
          )}
          {identityStatusNode}
        </span>
      );
    }

    if (breadcrumbs !== undefined && breadcrumbs.length > 0) {
      return (
        <span {...stylex.props(styles.breadcrumb)}>
          {breadcrumbs.map((crumb, index) => (
            <Fragment key={`${crumb.label}-${index}`}>
              {crumb.href !== undefined ? (
                <StyledRouteLink
                  href={crumb.href}
                  {...stylex.props(styles.breadcrumbLink)}
                  onClick={(event) => {
                    if (crumb.onNavigate === undefined || event.defaultPrevented || !isCurrentPageClick(event)) {
                      return;
                    }

                    event.preventDefault();
                    crumb.onNavigate();
                  }}
                >
                  {crumb.label}
                </StyledRouteLink>
              ) : (
                <Text>{crumb.label}</Text>
              )}
              <span aria-hidden {...stylex.props(styles.breadcrumbSeparator)}>
                /
              </span>
            </Fragment>
          ))}
          {resolvedTitle === null ? (
            <PendingChrome>
              <SkeletonText width="16ch" />
            </PendingChrome>
          ) : (
            renderBreadcrumbCurrentTitle(resolvedTitle)
          )}
          {identityStatusNode}
        </span>
      );
    }

    if (resolvedTitle === null) {
      return (
        <PendingChrome>
          <SkeletonText width="16ch" />
        </PendingChrome>
      );
    }

    return identityStatusNode !== null ? (
      <span {...stylex.props(styles.breadcrumb)}>
        <span>{resolvedTitle}</span>
        {identityStatusNode}
      </span>
    ) : (
      resolvedTitle
    );
  };

  const staleFailure = read !== undefined && canRenderReady && read.status === 'failed' ? read : null;
  const isStaleRetryable = staleFailure !== null && (staleFailure.kind ?? 'retryable') === 'retryable';

  const staleBannerNode =
    staleFailure !== null ? (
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
    ) : null;

  const wrapReadBoundary = (renderContent: () => ReactNode, renderPlaceholder: () => ReactNode): ReactNode => {
    if (read === undefined) {
      return renderContent();
    }

    if (isColdLoading) {
      return (
        <AsyncRegion
          label={resolvedTitle ?? archetype}
          state="pending"
          readState="cold"
          resourceKey={read.resourceKey}
          placeholder={renderPlaceholder()}
        />
      );
    }

    if (isColdFailure) {
      const failureKind: ReadFailureKind = read.kind ?? 'retryable';
      const resolvedErrorTitle = errorTitle ?? DEFAULT_READ_ERROR_TITLES[failureKind];

      return (
        <AsyncRegion
          label={resolvedTitle ?? archetype}
          state="failed"
          readState="failed"
          resourceKey={read.resourceKey}
        >
          <div {...stylex.props(styles.emptyCenter)}>
            <EmptyState
              title={resolvedErrorTitle}
              action={
                failureKind === 'retryable' && read.onRetry !== undefined ? (
                  <Button variant="outline" density="compact" onClick={() => read.onRetry?.()}>
                    {retryLabel}
                  </Button>
                ) : undefined
              }
            >
              {read.message}
            </EmptyState>
          </div>
        </AsyncRegion>
      );
    }

    return (
      <AsyncRegion
        label={resolvedTitle ?? archetype}
        state="ready"
        isRefreshing={read.status === 'pending'}
        hasRefreshStatus={freshness !== undefined}
        readState={read.status === 'ready' ? 'ready' : 'retained'}
        resourceKey={read.resourceKey}
      >
        <div {...stylex.props(styles.pageBody)}>
          {staleBannerNode}
          {renderContent()}
        </div>
      </AsyncRegion>
    );
  };

  if (body.kind === 'tabs') {
    const activeTabId = body.selectedId ?? uncontrolledTab ?? body.tabs[0].id;
    const activeTab = body.tabs.find((tab) => tab.id === activeTabId) ?? body.tabs[0];
    const tabHeadingId = `${baseId}-tab-${activeTab.id}`;
    const renderPlaceholder = (): ReactNode =>
      renderSingleBodyContent({
        single: activeTab.body,
        data: undefined,
        isColdLoading: true,
        isStaleOrFailed: false,
        status,
        alert: undefined,
        owner: 'tab',
        surfaceId: `${baseId}-${activeTab.id}`,
        tabHeadingId,
      });
    const renderContent = (): ReactNode =>
      renderSingleBodyContent({
        single: activeTab.body,
        data: readyData,
        isColdLoading: false,
        isStaleOrFailed,
        status,
        alert: resolvedAlert,
        owner: 'tab',
        surfaceId: `${baseId}-${activeTab.id}`,
        tabHeadingId,
      });

    return (
      <PageLayout
        title={renderToolbarTitle()}
        showBreadcrumb={back !== undefined || (breadcrumbs !== undefined && breadcrumbs.length > 0)}
        actions={headerActions}
        hasTabActionsSlot
        tabs={{
          label: body.label,
          selectedId: activeTab.id,
          idPrefix: baseId,
          onSelect: (next: TabId) => {
            if (body.selectedId === undefined) {
              setUncontrolledTab(next);
            }

            body.onSelect?.(next);
          },
          items: body.tabs.map((tab) => ({ id: tab.id, label: tab.label })),
        }}
        {...(scrollRestorationId !== undefined && { scrollRestorationId })}
      >
        <TabBarToolsPortal tools={resolvedBodyTools} />
        <div data-mechane-page={archetype} {...stylex.props(styles.pageBody)}>
          <div
            role="tabpanel"
            id={`${baseId}-panel-${activeTab.id}`}
            aria-labelledby={tabHeadingId}
            {...stylex.props(styles.tabPanel)}
          >
            {wrapReadBoundary(renderContent, renderPlaceholder)}
          </div>
        </div>
      </PageLayout>
    );
  }

  if (body.kind === 'route-tabs') {
    const activeTab = body.tabs.find((tab) => tab.id === body.selectedId) ?? body.tabs[0];
    const routeTabPrefix = `${baseId}-route-tab`;
    const tabHeadingId = `${routeTabPrefix}-${activeTab.id}`;
    const navigationItems: ReadonlyArray<PageNavigationItem<TabId>> = body.tabs.map((tab) => ({
      id: tab.id,
      label: tab.label,
      href: tab.href,
    }));
    const renderPlaceholder = (): ReactNode =>
      renderSingleBodyContent({
        single: body.body,
        data: undefined,
        isColdLoading: true,
        isStaleOrFailed: false,
        status,
        alert: undefined,
        owner: 'tab',
        surfaceId: `${baseId}-${activeTab.id}`,
        tabHeadingId,
      });
    const renderContent = (): ReactNode =>
      renderSingleBodyContent({
        single: body.body,
        data: readyData,
        isColdLoading: false,
        isStaleOrFailed,
        status,
        alert: resolvedAlert,
        owner: 'tab',
        surfaceId: `${baseId}-${activeTab.id}`,
        tabHeadingId,
      });

    return (
      <PageLayout
        title={renderToolbarTitle()}
        showBreadcrumb={back !== undefined || (breadcrumbs !== undefined && breadcrumbs.length > 0)}
        actions={headerActions}
        hasTabActionsSlot
        navigation={{
          label: body.label,
          selectedId: body.selectedId,
          idPrefix: routeTabPrefix,
          items: navigationItems,
          ...(body.onNavigate !== undefined && {
            onNavigate: (item: PageNavigationItem<TabId>) => body.onNavigate?.(item.id),
          }),
        }}
        {...(scrollRestorationId !== undefined && { scrollRestorationId })}
      >
        <TabBarToolsPortal tools={resolvedBodyTools} />
        <div data-mechane-page={archetype} {...stylex.props(styles.pageBody)}>
          <div role="tabpanel" aria-labelledby={tabHeadingId} {...stylex.props(styles.tabPanel)}>
            {wrapReadBoundary(renderContent, renderPlaceholder)}
          </div>
        </div>
      </PageLayout>
    );
  }

  const renderPlaceholder = (): ReactNode =>
    renderSingleBodyContent({
      single: body,
      data: undefined,
      isColdLoading: true,
      isStaleOrFailed: false,
      status,
      alert: undefined,
      owner: 'page',
      surfaceId: `${baseId}-surface`,
    });
  const renderContent = (): ReactNode =>
    renderSingleBodyContent({
      single: body,
      data: readyData,
      isColdLoading: false,
      isStaleOrFailed,
      status,
      alert: resolvedAlert,
      owner: 'page',
      surfaceId: `${baseId}-surface`,
    });

  return (
    <PageLayout
      title={renderToolbarTitle()}
      showBreadcrumb={back !== undefined || (breadcrumbs !== undefined && breadcrumbs.length > 0)}
      actions={headerActions}
      {...(scrollRestorationId !== undefined && { scrollRestorationId })}
    >
      <div data-mechane-page={archetype} {...stylex.props(styles.pageBody)}>
        {wrapReadBoundary(renderContent, renderPlaceholder)}
      </div>
    </PageLayout>
  );
}
