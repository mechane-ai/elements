import * as stylex from '@stylexjs/stylex';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { Fragment, useId, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { ActionButton } from '../../core/src/actions.tsx';
import { Button, CopyValue, MutationButton, RouteLink } from '../../core/src/index.ts';
import { StyledRouteLink } from '../../core/src/route-link.tsx';
import { Freshness } from '../../feedback/src/index.ts';
import type { FreshnessState } from '../../feedback/src/index.ts';
import { SkeletonText } from '../../feedback/src/skeleton.tsx';
import type {
  Action,
  ActionConfirmation,
  ActionConsequence,
  CopyAction,
  LocalAction,
  MutateAction,
  NavigationAction,
  SyncVoid,
} from '../../foundations/src/action.ts';
import type { NonLoadingLabel, NonRefreshLabel } from '../../foundations/src/labels.ts';
import { isSurfaceDescriptor } from '../../foundations/src/surface-descriptor.ts';
import type { SurfaceBleed, SurfaceDescriptor } from '../../foundations/src/surface-descriptor.ts';
import { TabSoleSurfaceContext } from '../../foundations/src/tab-sole-surface-context.tsx';
import { colors, spacing } from '../../foundations/src/tokens.stylex.ts';
import { Breadcrumb, isCurrentPageClick } from '../../navigation/src/index.ts';
import type { PageNavigationItem } from '../../navigation/src/index.ts';
import { Menu } from '../../overlays/src/index.ts';
import type { PageActionMenuItem } from './page-action-types.ts';
import { PageInset } from './page-inset.tsx';
import { PageLayout } from './page-layout.tsx';
import { ReadingColumn } from './reading-column.tsx';

export type {
  Action,
  ActionConfirmation,
  ActionConsequence,
  CopyAction,
  LocalAction,
  MutateAction,
  NavigationAction,
  NonRefreshLabel,
  PageActionMenuItem,
  SurfaceDescriptor,
  SyncVoid,
};

const styles = stylex.create({
  body: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0, minHeight: 0 },
  block: { minWidth: 0 },
  tabPanel: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0, minHeight: 0, paddingTop: 0 },
  actionRow: { display: 'flex', flexWrap: 'nowrap', flexShrink: 0, alignItems: 'center', gap: spacing.xs },
  breadcrumbSeparator: {
    display: 'inline-flex',
    alignItems: 'center',
    flexShrink: 0,
    color: colors.faint,
    userSelect: 'none',
  },
  breadcrumbAncestor: { color: colors.muted, whiteSpace: 'nowrap' },
  actionButtonContent: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs },
  linkAction: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs },
});

type PageMutateAction<Label extends string = string> = MutateAction<Label> & { readonly kind: 'mutate' };

/**
 * Typed page-header action for `WorkspacePage`, `RecordPage.View`, `CollectionPage`, `CollectionSection`, and
 * `WorkbenchPage`. Unified onto `Action` from foundations: manual Refresh buttons are excluded at compile time and
 * runtime, synchronous local callbacks use `SyncVoid`, and `consequence: 'destructive'` mutations require `confirm`.
 */
export type PageAction<Label extends string = string> =
  | NavigationAction<Label>
  | CopyAction<Label>
  | LocalAction<Label>
  | PageMutateAction<Label>
  | {
      readonly kind: 'create';
      readonly label: Label & NonRefreshLabel<Label>;
      readonly onAction: () => SyncVoid;
      readonly icon?: ReactNode;
      readonly isDisabled?: boolean | undefined;
      readonly isPending?: boolean | undefined;
    }
  | {
      readonly kind: 'navigate';
      readonly label: Label & NonRefreshLabel<Label>;
      readonly href: string;
      readonly onNavigate?: (() => SyncVoid) | undefined;
      readonly icon?: ReactNode;
      readonly trailingIcon?: ReactNode;
      readonly isExternal?: boolean | undefined;
      readonly appearance?: 'link' | 'button' | undefined;
    }
  | {
      readonly kind: 'export';
      readonly label: Label & NonRefreshLabel<Label>;
      readonly onAction: () => SyncVoid;
      readonly icon?: ReactNode;
      readonly isDisabled?: boolean | undefined;
      readonly isPending?: boolean | undefined;
    }
  | {
      readonly kind: 'menu';
      readonly label: Label & NonRefreshLabel<Label>;
      readonly icon?: ReactNode;
      readonly items: ReadonlyArray<PageActionMenuItem<Label>>;
      readonly isDisabled?: boolean | undefined;
    }
  | {
      readonly kind: 'action';
      readonly label: Label & NonRefreshLabel<Label>;
      readonly onAction: () => SyncVoid;
      readonly icon?: ReactNode;
      readonly isDisabled?: boolean | undefined;
      readonly isPending?: boolean | undefined;
    }
  | {
      readonly kind: 'destructive';
      readonly label: Label & NonRefreshLabel<Label>;
      readonly confirmTitle: string;
      readonly confirmDescription: ReactNode;
      readonly confirmLabel?: string | undefined;
      readonly requireTypedMatch?: string | undefined;
      readonly onConfirm: () => void | Promise<void>;
      readonly icon?: ReactNode;
      readonly isDisabled?: boolean | undefined;
      readonly isPending?: boolean | undefined;
    };

/** Bounded header action list (1 to 3 actions) preventing toolbar sprawl. */
export type PageActions<Label extends string = string> =
  | PageAction<Label>
  | readonly [PageAction<Label>]
  | readonly [PageAction<Label>, PageAction<Label>]
  | readonly [PageAction<Label>, PageAction<Label>, PageAction<Label>];

export type ExclusivePageActions<Label extends string = string> =
  | { readonly action?: PageAction<Label> | undefined; readonly actions?: never }
  | { readonly actions?: PageActions<Label> | undefined; readonly action?: never };

export type { SurfaceBleed };

/** Primary surface accepted by `WorkspacePage` and `RecordPage.View`: either a `ReactNode` or a `SurfaceDescriptor`. */
export type PageSurface = ReactNode | SurfaceDescriptor;

/**
 * Controlled-or-uncontrolled tab selection contract. Passing `selectedId` requires `onSelect` (or `onSelectTab`) so
 * inert controlled tabs are rejected at compile time.
 */
export type TabSelectionProps<TabId extends string = string> =
  | {
      readonly selectedId: TabId;
      readonly defaultSelectedId?: never;
      readonly onSelect: (tabId: TabId) => void;
      readonly onSelectTab?: never;
    }
  | {
      readonly selectedId: TabId;
      readonly defaultSelectedId?: never;
      readonly onSelect?: never;
      readonly onSelectTab: (tabId: TabId) => void;
    }
  | {
      readonly selectedId?: never;
      readonly defaultSelectedId?: TabId | undefined;
      readonly onSelect?: ((tabId: TabId) => void) | undefined;
      readonly onSelectTab?: ((tabId: TabId) => void) | undefined;
    };

/** Single-view body capped at 1 primary surface, or 1 inset summary strip paired with 1 primary surface. */
export type WorkspaceSurfaceBody =
  | { readonly kind: 'single'; readonly surface: PageSurface; readonly bleed?: SurfaceBleed | undefined }
  | {
      readonly kind: 'summary-and-surface';
      readonly summary: ReactNode;
      readonly surface: PageSurface;
      readonly bleed?: SurfaceBleed | undefined;
    };

/** One local tab inside `WorkspacePage` (`kind: 'tabs'`). Use `kind: 'route-tabs'` for routed navigation tabs. */
export type WorkspaceTab<TabId extends string = string> = {
  readonly id: TabId;
  readonly label: string;
  readonly content: WorkspaceSurfaceBody | SurfaceDescriptor;
};

/** One route tab inside a router-outlet `WorkspacePage` (`kind: 'route-tabs'`). */
export type WorkspaceRouteTab<TabId extends string = string> = {
  readonly id: TabId;
  readonly label: string;
  readonly href: string;
};

/** Breadcrumb segment for hierarchical workspace titles (e.g. `Costs > Account`). */
export type WorkspaceBreadcrumb = {
  readonly label: string;
  readonly href?: string | undefined;
  readonly onNavigate?: (() => void) | undefined;
};

/**
 * Closed body union for `WorkspacePage`. Caps each screen to 1 primary surface (or 1 summary strip + 1 surface) and
 * requires `tabs` or `route-tabs` (`>= 2`) for multi-view destinations.
 */
export type WorkspaceBody<TabId extends string = string> =
  | WorkspaceSurfaceBody
  | ({
      readonly kind: 'tabs';
      readonly label: string;
      readonly tabs: readonly [WorkspaceTab<TabId>, WorkspaceTab<TabId>, ...ReadonlyArray<WorkspaceTab<TabId>>];
    } & TabSelectionProps<TabId>)
  | {
      readonly kind: 'route-tabs';
      readonly label: string;
      readonly tabs: readonly [
        WorkspaceRouteTab<TabId>,
        WorkspaceRouteTab<TabId>,
        ...ReadonlyArray<WorkspaceRouteTab<TabId>>,
      ];
      readonly selectedId: TabId;
      readonly onNavigate?: ((tabId: TabId) => void) | undefined;
      readonly outlet: PageSurface;
      readonly bleed?: SurfaceBleed | undefined;
    };

export type WorkspacePageProps<
  TabId extends string = string,
  Label extends string = string,
  Title extends string = string,
> = {
  readonly title: Title & NonLoadingLabel<Title>;
  readonly breadcrumbs?: ReadonlyArray<WorkspaceBreadcrumb> | undefined;
  readonly body: WorkspaceBody<TabId>;
  readonly freshness?: FreshnessState | undefined;
  readonly scrollRestorationId?: string | undefined;
} & ExclusivePageActions<Label>;

const FORBIDDEN_REFRESH_WORDS: ReadonlySet<string> = new Set(['refresh', 'reload', 'refetch']);
const REFRESH_MODIFIERS: ReadonlySet<string> = new Set(['force', 'manual', 'hard', 'full', 'auto', 'quick', 'now']);
const REFRESH_LABEL_WORDS_MAX = 3;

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

function assertNotRefreshAction(action: PageAction): void {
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

type PageActionTuple =
  | readonly [PageAction]
  | readonly [PageAction, PageAction]
  | readonly [PageAction, PageAction, PageAction];

function isActionTuple(value: PageActions): value is PageActionTuple {
  return Array.isArray(value);
}

function normalizePageActions(
  action: PageAction | undefined,
  actions: PageActions | undefined,
): ReadonlyArray<PageAction> {
  if (actions !== undefined) {
    return isActionTuple(actions) ? actions : [actions];
  }

  return action === undefined ? [] : [action];
}

function NavigatePageAction({
  action,
}: {
  readonly action: Extract<PageAction, { readonly kind: 'navigate' | 'navigation' }>;
}): ReactNode {
  const isExternal = action.isExternal === true;
  const isButton = action.appearance === 'button';

  function handleClick(event: MouseEvent<HTMLAnchorElement>): void {
    const isNotPlainClick = event.defaultPrevented || !isCurrentPageClick(event);

    if (action.onNavigate === undefined || isExternal || isNotPlainClick) {
      return;
    }

    event.preventDefault();
    action.onNavigate();
  }

  const content = (
    <>
      {action.icon}
      <span>{action.label}</span>
      {action.trailingIcon ?? (isExternal ? <ArrowUpRight size={14} aria-hidden /> : null)}
    </>
  );

  if (isButton) {
    return (
      <ActionButton
        data-mechane-page-action=""
        variant="outline"
        density="compact"
        render={
          <RouteLink
            href={action.href}
            {...(isExternal && { target: '_blank', rel: 'noreferrer' })}
            onClick={handleClick}
          />
        }
      >
        <span {...stylex.props(styles.actionButtonContent)}>{content}</span>
      </ActionButton>
    );
  }

  return (
    <StyledRouteLink
      data-mechane-page-action=""
      href={action.href}
      {...(isExternal && { target: '_blank', rel: 'noreferrer' })}
      onClick={handleClick}
      {...stylex.props(styles.linkAction)}
    >
      {content}
    </StyledRouteLink>
  );
}

function SinglePageAction({ action }: { readonly action: PageAction }): ReactNode {
  assertNotRefreshAction(action);

  if (action.kind === 'navigate' || action.kind === 'navigation') {
    return <NavigatePageAction action={action} />;
  }

  if (action.kind === 'copy') {
    return (
      <CopyValue
        data-mechane-page-action=""
        render={<Button variant="outline" density="compact" />}
        value={action.value}
        label={action.label}
        {...(action.copiedLabel !== undefined && { copiedLabel: action.copiedLabel })}
      >
        {action.label}
      </CopyValue>
    );
  }

  if (action.kind === 'menu') {
    return (
      <Menu.Root>
        <Menu.Trigger
          render={
            <Button
              data-mechane-page-action=""
              variant="outline"
              density="compact"
              {...(action.isDisabled !== undefined && { disabled: action.isDisabled })}
            />
          }
        >
          <span {...stylex.props(styles.actionButtonContent)}>
            {action.icon}
            <span>{action.label}</span>
            <ChevronDown size={14} aria-hidden />
          </span>
        </Menu.Trigger>
        <Menu.Popup align="end">
          {action.items.map((item) => (
            <Menu.Item
              key={item.id}
              {...(item.isDisabled !== undefined && { disabled: item.isDisabled })}
              onSelect={() => item.onSelect()}
            >
              {item.label}
            </Menu.Item>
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
        label={action.label}
        onRun={action.onRun}
        {...(action.icon !== undefined && { icon: action.icon })}
        {...(action.tone !== undefined && { tone: action.tone })}
        {...(action.variant !== undefined && { variant: action.variant })}
        {...(action.isDisabled !== undefined && { disabled: action.isDisabled })}
        {...consequenceProps}
        {...(action.successToast !== undefined && { successToast: action.successToast })}
        {...(action.errorTitle !== undefined && { errorTitle: action.errorTitle })}
      />
    );
  }

  if (action.kind === 'destructive') {
    return (
      <MutationButton
        data-mechane-page-action=""
        density="compact"
        variant="outline"
        label={action.label}
        consequence="destructive"
        confirm={{
          title: action.confirmTitle,
          description: action.confirmDescription,
          ...(action.confirmLabel !== undefined && { confirmLabel: action.confirmLabel }),
          ...(action.requireTypedMatch !== undefined && { requireTypedMatch: action.requireTypedMatch }),
          tone: 'negative',
        }}
        {...(action.icon !== undefined && { icon: action.icon })}
        {...(action.isDisabled !== undefined && { disabled: action.isDisabled })}
        onRun={async () => {
          await action.onConfirm();
        }}
      />
    );
  }

  const variant =
    action.kind === 'create' ? 'solid' : action.kind === 'local' ? (action.variant ?? 'outline') : 'outline';
  const isPending = action.kind === 'local' ? undefined : action.isPending;

  return (
    <Button
      data-mechane-page-action=""
      variant={variant}
      density="compact"
      {...(action.isDisabled !== undefined && { disabled: action.isDisabled })}
      {...(isPending !== undefined && { isPending })}
      onClick={() => action.onAction()}
    >
      <span {...stylex.props(styles.actionButtonContent)}>
        {action.icon}
        <span>{action.label}</span>
      </span>
    </Button>
  );
}

/** Renders quiet non-live `freshness` and up to 3 typed `PageAction` controls in the single-row 48px toolbar. */
export function renderPageActions(options: {
  readonly action?: PageAction | undefined;
  readonly actions?: PageActions | undefined;
  readonly freshness?: FreshnessState | undefined;
}): ReactNode {
  const list = normalizePageActions(options.action, options.actions);
  const showFreshness = options.freshness !== undefined && options.freshness.state !== 'live';

  if (list.length === 0 && !showFreshness) {
    return undefined;
  }

  return (
    <div {...stylex.props(styles.actionRow)}>
      {showFreshness && <Freshness state={options.freshness} />}
      {list.map((item) => (
        <SinglePageAction
          key={item.kind === 'mutate' ? `mutate-${item.id ?? item.label}` : `${item.kind}-${item.label}`}
          action={item}
        />
      ))}
    </div>
  );
}

export function resolvePageSurface(
  surface: PageSurface,
  explicitBleed: SurfaceBleed | undefined,
  defaultBleed: SurfaceBleed = 'inset',
): { readonly node: ReactNode; readonly bleed: SurfaceBleed } {
  if (isSurfaceDescriptor(surface)) {
    return { node: surface.node, bleed: explicitBleed ?? surface.bleed };
  }

  return { node: surface, bleed: explicitBleed ?? defaultBleed };
}

export function wrapSurface(node: ReactNode, bleed: SurfaceBleed): ReactNode {
  if (bleed === 'full') {
    return node;
  }

  if (bleed === 'reading') {
    return <ReadingColumn>{node}</ReadingColumn>;
  }

  return <PageInset>{node}</PageInset>;
}

function renderSurfaceBody(body: WorkspaceSurfaceBody): ReactNode {
  const resolved = resolvePageSurface(body.surface, body.bleed, 'inset');
  const surfaceNode = wrapSurface(resolved.node, resolved.bleed);

  if (body.kind === 'single') {
    return (
      <div data-mechane-block="surface" data-mechane-bleed={resolved.bleed} {...stylex.props(styles.body)}>
        {surfaceNode}
      </div>
    );
  }

  return (
    <div {...stylex.props(styles.body)}>
      <div data-mechane-block="summary" data-mechane-bleed="inset" {...stylex.props(styles.block)}>
        <PageInset>{body.summary}</PageInset>
      </div>
      <div data-mechane-block="surface" data-mechane-bleed={resolved.bleed} {...stylex.props(styles.body)}>
        {surfaceNode}
      </div>
    </div>
  );
}

function renderWorkspaceTitle(title: string, breadcrumbs: ReadonlyArray<WorkspaceBreadcrumb> | undefined): ReactNode {
  if (breadcrumbs === undefined || breadcrumbs.length === 0) {
    return title;
  }

  return (
    <Breadcrumb.List>
      {breadcrumbs.map((crumb) => (
        <Fragment key={`${crumb.href ?? 'crumb'}-${crumb.label}`}>
          <Breadcrumb.Item>
            {crumb.href === undefined ? (
              <span {...stylex.props(styles.breadcrumbAncestor)}>{crumb.label}</span>
            ) : (
              <Breadcrumb.Link
                href={crumb.href}
                onClick={(event) => {
                  if (crumb.onNavigate === undefined || event.defaultPrevented || !isCurrentPageClick(event)) {
                    return;
                  }

                  event.preventDefault();
                  crumb.onNavigate();
                }}
              >
                {crumb.label}
              </Breadcrumb.Link>
            )}
          </Breadcrumb.Item>
          <li role="presentation" aria-hidden {...stylex.props(styles.breadcrumbSeparator)}>
            /
          </li>
        </Fragment>
      ))}
      <Breadcrumb.Item>
        <Breadcrumb.Current>{title}</Breadcrumb.Current>
      </Breadcrumb.Item>
    </Breadcrumb.List>
  );
}

/**
 * Primary shell for overviews, analytics, and multi-view workspaces. Enforces editorial restraint structurally: at most
 * 1 primary surface (optionally paired with 1 summary strip), or a built-in tab bar (`tabs` or `route-tabs`, `>= 2`).
 */
export function WorkspacePage<
  TabId extends string = string,
  Label extends string = string,
  Title extends string = string,
>({
  title,
  breadcrumbs,
  body,
  action,
  actions,
  freshness,
  scrollRestorationId,
}: WorkspacePageProps<TabId, Label, Title>): ReactNode {
  const tabsId = useId();
  const firstTabId = body.kind === 'tabs' ? body.tabs[0].id : undefined;

  const [localTabId, setLocalTabId] = useState<TabId | undefined>(
    body.kind === 'tabs' ? (body.defaultSelectedId ?? firstTabId) : undefined,
  );

  const headerActions = renderPageActions({ action, actions, freshness });
  const headerTitle = renderWorkspaceTitle(title, breadcrumbs);
  const hasBreadcrumbs = breadcrumbs !== undefined && breadcrumbs.length > 0;

  if (body.kind === 'route-tabs') {
    const items: ReadonlyArray<PageNavigationItem<TabId>> = body.tabs.map((tab) => ({
      id: tab.id,
      label: tab.label,
      href: tab.href,
    }));

    const resolvedOutlet = resolvePageSurface(body.outlet, body.bleed, 'full');

    return (
      <PageLayout
        title={headerTitle}
        showBreadcrumb={hasBreadcrumbs}
        actions={headerActions}
        hasTabActionsSlot={resolvedOutlet.bleed === 'full'}
        {...(scrollRestorationId !== undefined && { scrollRestorationId })}
        navigation={{
          label: body.label,
          items,
          selectedId: body.selectedId,
          onNavigate: (item) => {
            body.onNavigate?.(item.id);
          },
        }}
      >
        <div data-mechane-page="workspace" {...stylex.props(styles.body)}>
          <div data-mechane-block="surface" data-mechane-bleed={resolvedOutlet.bleed} {...stylex.props(styles.body)}>
            <TabSoleSurfaceContext value={true}>
              {wrapSurface(resolvedOutlet.node, resolvedOutlet.bleed)}
            </TabSoleSurfaceContext>
          </div>
        </div>
      </PageLayout>
    );
  }

  if (body.kind !== 'tabs') {
    return (
      <PageLayout
        title={headerTitle}
        showBreadcrumb={hasBreadcrumbs}
        actions={headerActions}
        {...(scrollRestorationId !== undefined && { scrollRestorationId })}
      >
        <div data-mechane-page="workspace" {...stylex.props(styles.body)}>
          <TabSoleSurfaceContext value={false}>{renderSurfaceBody(body)}</TabSoleSurfaceContext>
        </div>
      </PageLayout>
    );
  }

  const activeId = body.selectedId ?? localTabId ?? body.tabs[0].id;
  const activeTab = body.tabs.find((tab) => tab.id === activeId) ?? body.tabs[0];
  const activeContent: WorkspaceSurfaceBody = isSurfaceDescriptor(activeTab.content)
    ? { kind: 'single', surface: activeTab.content }
    : activeTab.content;
  const activeSurfaceBleed = resolvePageSurface(activeContent.surface, activeContent.bleed, 'inset').bleed;
  const hasTabActionsSlot = activeContent.kind === 'summary-and-surface' || activeSurfaceBleed === 'full';
  const onSelectCallback = body.onSelect ?? body.onSelectTab;

  return (
    <PageLayout
      title={headerTitle}
      showBreadcrumb={hasBreadcrumbs}
      actions={headerActions}
      hasTabActionsSlot={hasTabActionsSlot}
      {...(scrollRestorationId !== undefined && { scrollRestorationId })}
      tabs={{
        idPrefix: tabsId,
        label: body.label,
        items: body.tabs.map((tab) => ({ id: tab.id, label: tab.label })),
        selectedId: activeTab.id,
        onSelect: (next) => {
          if (body.selectedId === undefined) {
            setLocalTabId(next);
          }

          onSelectCallback?.(next);
        },
      }}
    >
      <div data-mechane-page="workspace" {...stylex.props(styles.body)}>
        <div
          role="tabpanel"
          id={`${tabsId}-panel-${activeTab.id}`}
          aria-labelledby={`${tabsId}-tab-${activeTab.id}`}
          {...stylex.props(styles.tabPanel)}
        >
          <TabSoleSurfaceContext value={activeContent.kind === 'single'}>
            {renderSurfaceBody(activeContent)}
          </TabSoleSurfaceContext>
        </div>
      </div>
    </PageLayout>
  );
}

export type WorkspacePagePlaceholderProps = {
  /** Approximate title width while the route or shell resolves (default: `"16ch"`). */
  readonly titleWidth?: string | undefined;
  readonly placeholder?: ReactNode;
  readonly bleed?: SurfaceBleed | undefined;
};

/** Zero-CLS cold-start placeholder matching `WorkspacePage` header and body geometry before routes resolve. */
export function WorkspacePagePlaceholder({
  titleWidth = '16ch',
  placeholder,
  bleed = 'inset',
}: WorkspacePagePlaceholderProps): ReactNode {
  return (
    <PageLayout title={<SkeletonText width={titleWidth} />}>
      <div data-mechane-page="workspace" {...stylex.props(styles.body)}>
        {placeholder !== undefined && placeholder !== null && wrapSurface(placeholder, bleed)}
      </div>
    </PageLayout>
  );
}
