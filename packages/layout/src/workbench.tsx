import * as stylex from '@stylexjs/stylex';
import { ArrowLeft, Check, ChevronDown, PanelRightClose, PanelRightOpen, X } from 'lucide-react';
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../../core/src/index.ts';
import type { FreshnessState } from '../../feedback/src/freshness.tsx';
import type { PageRead } from '../../feedback/src/read-view.tsx';
import type { SyncVoid } from '../../foundations/src/action.ts';
import { resolveFacts } from '../../foundations/src/page-types.ts';
import type {
  AlertSpec,
  BoundedPageActions,
  PageBody,
  RemovedPageSlots,
  SingleBody,
  StatusSpec,
  TabbedBody,
  Value,
} from '../../foundations/src/page-types.ts';
import { createSurface, resolveSurfaceRecord } from '../../foundations/src/surface-descriptor.ts';
import type { Surface, SurfaceBleed, SurfaceHostContext } from '../../foundations/src/surface-descriptor.ts';
import { colors, controls, pageGeometry, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { useScrollTabIndex } from '../../foundations/src/use-scroll-tab-index.ts';
import { Tabs } from '../../navigation/src/tabs.tsx';
import { Menu } from '../../overlays/src/index.ts';
import { frameConditions } from './frame.stylex.ts';
import { PageHost, renderFactList, wrapSurfaceBleed } from './page-host.tsx';
import type { PageBack } from './page-host.tsx';
import { Resizable } from './resizable.tsx';
import type { PageReadInput } from './workspace-page.tsx';

/** Internal context signaling that a surface (such as `Conversation`) is hosted inside a compact 360px workbench rail. */
export const InspectorRailContext = createContext<boolean>(false);

export function useIsInspectorRail(): boolean {
  return useContext(InspectorRailContext);
}

const styles = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100dvh',
    maxHeight: '100%',
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    containerType: 'inline-size',
    containerName: 'workbench',
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.regularWeight,
    WebkitFontSmoothing: 'antialiased',
  },
  body: { display: 'flex', flex: 1, minWidth: 0, minHeight: 0, overflow: 'clip', position: 'relative' },
  toolbarRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    flexShrink: 0,
    paddingBlock: spacing.xs,
    paddingInline: pageGeometry.inset,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: colors.surface,
  },
  scroll: {
    'overflowY': 'auto',
    'overscrollBehaviorY': 'contain',
    'flex': 1,
    'minWidth': 0,
    'minHeight': 0,
    'outlineStyle': 'none',
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: -2,
    },
  },
  footer: {
    flexShrink: 0,
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  split: { position: 'relative' },
  pane: { display: 'flex', flexDirection: 'column' },
  fullPane: { position: 'absolute', inset: 0 },
  compactInspector: { position: { default: 'relative', [frameConditions.workbenchCompact]: 'absolute' }, inset: 0 },
  desktopOnly: { display: { default: 'flex', [frameConditions.workbenchCompact]: 'none' } },
  inspector: {
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    minWidth: 0,
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  inspectorHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    flexShrink: 0,
    minHeight: pageGeometry.toolbarHeight,
    paddingInline: spacing.md,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: colors.surface,
  },
  inspectorTitle: {
    fontSize: typography.bodySize,
    fontWeight: typography.mediumWeight,
    color: colors.ink,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  inspectorBackContent: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs },
  inspectorMenuCheckSlot: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '14px',
    flexShrink: 0,
    color: colors.ink,
  },
  inspectorMenuItem: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs },
  inspectorBody: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, overflow: 'auto' },
  inspectorTabs: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0 },
  inspectorTabList: { flexShrink: 0 },
  inspectorTabPanel: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, overflow: 'auto' },
  inspectorFactsBand: {
    flexShrink: 0,
    paddingBlock: spacing.sm,
    paddingInline: spacing.md,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: colors.surface,
    minWidth: 0,
  },
  inspectorSummaryBand: {
    flexShrink: 0,
    paddingBlock: spacing.sm,
    paddingInline: spacing.md,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: colors.surface,
    minWidth: 0,
  },
  inspectorPropertiesSection: {
    flexShrink: 0,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    minWidth: 0,
  },
  inspectorStackedContainer: { display: 'flex', flexDirection: 'column', flexShrink: 0, minWidth: 0 },
  mainPaneContent: { display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0 },
  toggleContent: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs },
});

export type WorkbenchBack = PageBack;

type ControlledDisclosureState = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => SyncVoid;
  readonly defaultOpen?: never;
};

type UncontrolledDisclosureState = {
  readonly open?: never;
  readonly onOpenChange?: ((open: boolean) => SyncVoid) | undefined;
  readonly defaultOpen?: boolean | undefined;
};

/** Controlled or uncontrolled disclosure state for the workbench inspector rail (defaults to closed). */
export type DisclosureState = ControlledDisclosureState | UncontrolledDisclosureState;

export type InspectorSurfaceKind = 'detail' | 'conversation' | 'collection' | 'reading' | 'content';

export type InspectorBody<Data = void> =
  | SingleBody<Data, InspectorSurfaceKind>
  | TabbedBody<Data, InspectorSurfaceKind>;

export type WorkbenchPrimaryKind = 'panes' | 'viewport' | 'chart' | 'collection' | 'reading' | 'content';

export type WorkbenchInspectorSpec<Data = void> = (
  | (ControlledDisclosureState & {
      /** Suppresses the built-in toolbar row toggle button when the hosting page toolbar already owns the inspector toggle. */
      readonly hideToggle?: boolean | undefined;
    })
  | (UncontrolledDisclosureState & {
      /** Suppressing the built-in toggle requires controlled `open` and `onOpenChange` state. */
      readonly hideToggle?: false | undefined;
    })
) & {
  readonly label: string;
  readonly backLabel?: string | undefined;
  readonly navigationStyle?: 'tabs' | 'menu' | undefined;
  readonly body: InspectorBody<Data>;
};

export type WorkbenchSurfaceSpec<Data = void> = {
  readonly surface: Surface<WorkbenchPrimaryKind, Data>;
  readonly inspector?: WorkbenchInspectorSpec<Data> | undefined;
};

type InternalWorkbenchHostProps<Data> = {
  readonly spec: WorkbenchSurfaceSpec<Data>;
  readonly data: Data | undefined;
  readonly isPlaceholder: boolean;
  readonly host: SurfaceHostContext;
};

function renderInspectorSingleBody<Data>({
  single,
  data,
  isPlaceholder,
  surfaceId,
  isTab,
}: {
  readonly single: SingleBody<Data, InspectorSurfaceKind>;
  readonly data: Data | undefined;
  readonly isPlaceholder: boolean;
  readonly surfaceId: string;
  readonly isTab: boolean;
}): ReactNode {
  const record = resolveSurfaceRecord(single.surface);
  const summaryRecord = single.summary !== undefined ? resolveSurfaceRecord(single.summary) : null;
  const propertiesRecord = single.properties !== undefined ? resolveSurfaceRecord(single.properties) : null;
  const resolvedFacts = !isPlaceholder ? resolveFacts(single.facts, data as Data) : [];
  const hasFacts = single.facts !== undefined && single.facts.length > 0;
  const isTabSoleSurface = isTab && !hasFacts && summaryRecord === null && propertiesRecord === null;

  const inspectorHost: SurfaceHostContext = { surfaceId, owner: 'inspector', isTabSoleSurface, isInspectorRail: true };
  const summaryHost: SurfaceHostContext = {
    surfaceId: `${surfaceId}-summary`,
    owner: 'inspector',
    isTabSoleSurface: false,
    isInspectorRail: true,
  };
  const propertiesHost: SurfaceHostContext = {
    surfaceId: `${surfaceId}-properties`,
    owner: 'inspector',
    isTabSoleSurface: false,
    isInspectorRail: true,
  };

  const hasSupplementary = hasFacts || summaryRecord !== null || propertiesRecord !== null;
  const containerStyle = hasSupplementary ? styles.inspectorStackedContainer : styles.mainPaneContent;

  return (
    <div data-mechane-inspector-flow={hasSupplementary ? 'stacked' : 'fill'} {...stylex.props(containerStyle)}>
      {resolvedFacts.length > 0 ? (
        <div data-mechane-identity-band="" {...stylex.props(styles.inspectorFactsBand)}>
          {renderFactList(resolvedFacts)}
        </div>
      ) : null}
      {summaryRecord !== null ? (
        <div
          data-mechane-block={isPlaceholder ? 'surface' : 'summary'}
          data-mechane-surface-owner="inspector"
          data-mechane-surface-kind={summaryRecord.kind}
          {...stylex.props(styles.inspectorSummaryBand)}
        >
          {isPlaceholder
            ? summaryRecord.renderPlaceholder(summaryHost)
            : summaryRecord.render(data as Data, summaryHost)}
        </div>
      ) : null}
      <div
        data-mechane-surface-owner="inspector"
        data-mechane-surface-kind={record.kind}
        {...stylex.props(containerStyle)}
      >
        {isPlaceholder ? record.renderPlaceholder(inspectorHost) : record.render(data as Data, inspectorHost)}
      </div>
      {propertiesRecord !== null ? (
        <aside
          aria-label="Properties"
          data-mechane-surface-owner="inspector"
          data-mechane-surface-kind={propertiesRecord.kind}
          {...stylex.props(styles.inspectorPropertiesSection)}
        >
          {isPlaceholder
            ? propertiesRecord.renderPlaceholder(propertiesHost)
            : propertiesRecord.render(data as Data, propertiesHost)}
        </aside>
      ) : null}
    </div>
  );
}

function InspectorBodyView<Data>({
  body,
  data,
  isPlaceholder,
  baseId,
  hideTabList = false,
  resolvedTabId,
  onSelectTab,
}: {
  readonly body: InspectorBody<Data>;
  readonly data: Data | undefined;
  readonly isPlaceholder: boolean;
  readonly baseId: string;
  readonly hideTabList?: boolean | undefined;
  readonly resolvedTabId?: string | undefined;
  readonly onSelectTab?: ((nextId: string) => void) | undefined;
}): ReactNode {
  const initialTabId = body.kind === 'tabs' ? (body.defaultSelectedId ?? body.tabs[0].id) : undefined;
  const [uncontrolledTabId, setUncontrolledTabId] = useState<string | undefined>(initialTabId);

  if (body.kind === 'single') {
    return renderInspectorSingleBody({
      single: body,
      data,
      isPlaceholder,
      surfaceId: `${baseId}-inspector`,
      isTab: false,
    });
  }

  const requestedTabId = resolvedTabId ?? body.selectedId ?? uncontrolledTabId ?? body.tabs[0].id;
  const activeTab = body.tabs.find((tab) => tab.id === requestedTabId) ?? body.tabs[0];

  if (hideTabList) {
    const record = resolveSurfaceRecord(activeTab.body.surface);
    const inspectorHost: SurfaceHostContext = {
      surfaceId: `${baseId}-inspector-${activeTab.id}`,
      owner: 'inspector',
      isTabSoleSurface: true,
      isInspectorRail: true,
    };

    return (
      <div
        data-mechane-surface-owner="inspector"
        data-mechane-surface-kind={record.kind}
        {...stylex.props(styles.mainPaneContent)}
      >
        {isPlaceholder ? record.renderPlaceholder(inspectorHost) : record.render(data as Data, inspectorHost)}
      </div>
    );
  }

  return (
    <Tabs.Root<string>
      value={activeTab.id}
      onValueChange={(nextValue) => {
        if (nextValue === null) {
          return;
        }

        if (body.selectedId === undefined) {
          setUncontrolledTabId(nextValue);
        }

        onSelectTab?.(nextValue);
        body.onSelect?.(nextValue);
      }}
      {...stylex.props(styles.inspectorTabs)}
    >
      <Tabs.List aria-label={body.label} {...stylex.props(styles.inspectorTabList)}>
        {body.tabs.map((tab) => (
          <Tabs.Tab key={tab.id} value={tab.id}>
            {tab.label}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {body.tabs.map((tab) => {
        const isSelected = tab.id === activeTab.id;

        return (
          <Tabs.Panel key={tab.id} value={tab.id} {...stylex.props(styles.inspectorTabPanel)}>
            {isSelected
              ? renderInspectorSingleBody({
                  single: tab.body,
                  data,
                  isPlaceholder,
                  surfaceId: `${baseId}-inspector-${tab.id}`,
                  isTab: true,
                })
              : null}
          </Tabs.Panel>
        );
      })}
    </Tabs.Root>
  );
}

function WorkbenchSurfaceHost<Data>({ spec, data, isPlaceholder, host }: InternalWorkbenchHostProps<Data>): ReactNode {
  const id = useId();
  const inspectorSpec = spec.inspector;
  const isControlled = inspectorSpec !== undefined && inspectorSpec.open !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(inspectorSpec?.defaultOpen === true);
  const isInspectorOpen =
    inspectorSpec !== undefined && (isControlled ? inspectorSpec.open === true : uncontrolledOpen);
  const inspectorBody = inspectorSpec?.body;
  const initialMenuTabId =
    inspectorBody?.kind === 'tabs' ? (inspectorBody.defaultSelectedId ?? inspectorBody.tabs[0].id) : undefined;
  const [uncontrolledMenuTabId, setUncontrolledMenuTabId] = useState<string | undefined>(initialMenuTabId);
  const useMenuNav = inspectorSpec?.navigationStyle === 'menu' && inspectorBody?.kind === 'tabs';
  const activeMenuTab =
    inspectorBody?.kind === 'tabs'
      ? (inspectorBody.tabs.find(
          (tab) => tab.id === (inspectorBody.selectedId ?? uncontrolledMenuTabId ?? inspectorBody.tabs[0].id),
        ) ?? inspectorBody.tabs[0])
      : undefined;

  const mainPaneRef = useRef<HTMLDivElement>(null);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const inspectorAsideRef = useRef<HTMLElement>(null);
  const invokerRef = useRef<HTMLElement | null>(null);
  const prevOpenRef = useRef(isInspectorOpen);

  function setInspectorOpen(next: boolean): void {
    if (!isControlled) {
      setUncontrolledOpen(next);
    }

    inspectorSpec?.onOpenChange?.(next);
  }

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = isInspectorOpen;

    if (!wasOpen && isInspectorOpen) {
      const active = document.activeElement;

      if (active instanceof HTMLElement && !inspectorAsideRef.current?.contains(active)) {
        invokerRef.current = active;
      }
    } else if (wasOpen && !isInspectorOpen) {
      const target = invokerRef.current?.isConnected === true ? invokerRef.current : toggleButtonRef.current;
      invokerRef.current = null;
      target?.focus();
    }
  }, [isInspectorOpen]);

  const primaryRecord = resolveSurfaceRecord(spec.surface);
  const primaryHost: SurfaceHostContext = {
    surfaceId: `${host.surfaceId}-primary`,
    owner: 'workbench',
    isTabSoleSurface: false,
  };

  const primaryNode = (
    <div
      data-mechane-surface-owner="workbench"
      data-mechane-surface-kind={primaryRecord.kind}
      {...stylex.props(styles.mainPaneContent)}
    >
      {isPlaceholder ? primaryRecord.renderPlaceholder(primaryHost) : primaryRecord.render(data as Data, primaryHost)}
    </div>
  );

  return (
    <div data-mechane-workbench="" {...stylex.props(styles.root)}>
      {inspectorSpec !== undefined && !inspectorSpec.hideToggle ? (
        <div {...stylex.props(styles.toolbarRow)}>
          <Button
            ref={toggleButtonRef}
            type="button"
            variant="outline"
            density="compact"
            aria-expanded={isInspectorOpen}
            data-mechane-inspector-toggle=""
            onClick={() => setInspectorOpen(!isInspectorOpen)}
          >
            <span {...stylex.props(styles.toggleContent)}>
              {isInspectorOpen ? <PanelRightClose size={14} aria-hidden /> : <PanelRightOpen size={14} aria-hidden />}
              <span>{inspectorSpec.label}</span>
            </span>
          </Button>
        </div>
      ) : null}
      <div {...stylex.props(styles.body)}>
        <Resizable.Root disabled={!isInspectorOpen} {...stylex.props(styles.split)}>
          <Resizable.Pane
            id={`${id}-main`}
            initialSizePercent={72}
            minimumSizePercent={35}
            {...stylex.props(styles.pane, isInspectorOpen ? styles.desktopOnly : styles.fullPane)}
          >
            <div ref={mainPaneRef} {...stylex.props(styles.mainPaneContent)}>
              {primaryNode}
            </div>
          </Resizable.Pane>
          {inspectorSpec !== undefined && isInspectorOpen ? (
            <>
              <Resizable.Handle aria-label={`Resize ${inspectorSpec.label}`} {...stylex.props(styles.desktopOnly)} />
              <Resizable.Pane
                id={`${id}-inspector`}
                initialSizePercent={28}
                minimumSizePercent={20}
                maximumSizePercent={60}
                {...stylex.props(styles.pane, styles.compactInspector)}
              >
                <aside
                  ref={inspectorAsideRef}
                  aria-label={inspectorSpec.label}
                  data-mechane-inspector="open"
                  {...stylex.props(styles.inspector)}
                >
                  <div data-mechane-inspector-header="" {...stylex.props(styles.inspectorHeader)}>
                    {useMenuNav && inspectorSpec.body.kind === 'tabs' && activeMenuTab !== undefined ? (
                      <Menu.Root>
                        <Menu.Trigger render={<Button type="button" variant="ghost" density="compact" />}>
                          <span {...stylex.props(styles.inspectorBackContent)}>
                            <span {...stylex.props(styles.inspectorTitle)}>{activeMenuTab.label}</span>
                            <ChevronDown size={14} aria-hidden />
                          </span>
                        </Menu.Trigger>
                        <Menu.Popup align="start">
                          {inspectorSpec.body.tabs.map((tab) => (
                            <Menu.Item
                              key={tab.id}
                              onSelect={() => {
                                if (inspectorSpec.body.kind === 'tabs') {
                                  if (inspectorSpec.body.selectedId === undefined) {
                                    setUncontrolledMenuTabId(tab.id);
                                  }
                                  inspectorSpec.body.onSelect?.(tab.id);
                                }
                              }}
                            >
                              <span {...stylex.props(styles.inspectorMenuItem)}>
                                <span {...stylex.props(styles.inspectorMenuCheckSlot)}>
                                  {tab.id === activeMenuTab.id ? <Check size={13} aria-hidden /> : null}
                                </span>
                                <span>{tab.label}</span>
                              </span>
                            </Menu.Item>
                          ))}
                        </Menu.Popup>
                      </Menu.Root>
                    ) : (
                      <span {...stylex.props(styles.inspectorTitle)}>{inspectorSpec.label}</span>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      density="compact"
                      data-mechane-inspector-close=""
                      aria-label={inspectorSpec.backLabel ?? 'Close'}
                      title={inspectorSpec.backLabel ?? 'Close'}
                      onClick={() => setInspectorOpen(false)}
                    >
                      {useMenuNav ? (
                        <X size={15} aria-hidden />
                      ) : (
                        <span {...stylex.props(styles.inspectorBackContent)}>
                          <ArrowLeft size={14} aria-hidden />
                          <span>{inspectorSpec.backLabel ?? 'Close'}</span>
                        </span>
                      )}
                    </Button>
                  </div>
                  <InspectorRailContext value={true}>
                    <div {...stylex.props(styles.inspectorBody)}>
                      <InspectorBodyView
                        body={inspectorSpec.body}
                        data={data}
                        isPlaceholder={isPlaceholder}
                        baseId={id}
                        hideTabList={useMenuNav}
                        resolvedTabId={activeMenuTab?.id}
                      />
                    </div>
                  </InspectorRailContext>
                </aside>
              </Resizable.Pane>
            </>
          ) : null}
        </Resizable.Root>
      </div>
    </div>
  );
}

/**
 * Creates a full-height `Surface<'workbench', Data>` pairing one primary viewport/chart/collection surface with an
 * optional resizable inspector rail that starts **closed by default**.
 */
export function workbenchSurface<Data = unknown>(spec: WorkbenchSurfaceSpec<Data>): Surface<'workbench', Data> {
  return createSurface({
    kind: 'workbench',
    bleed: 'full',
    render: (data, host) => <WorkbenchSurfaceHost spec={spec} data={data} isPlaceholder={false} host={host} />,
    renderPlaceholder: (host) => <WorkbenchSurfaceHost spec={spec} data={undefined} isPlaceholder={true} host={host} />,
  });
}

/** Allowed body surfaces inside `WorkbenchPage` (workbench primary view, plus optional collection/detail/content/sections tabs). */
export type WorkbenchPageSurfaceKind = 'panes' | 'workbench' | 'collection' | 'detail' | 'content' | 'sections';

export type WorkbenchPageProps<
  Data = void,
  TabId extends string = string,
  Label extends string = string,
> = RemovedPageSlots &
  PageReadInput<Data> & {
    readonly title: Value<NoInfer<Data>, string>;
    readonly identityStatus?: Value<NoInfer<Data>, string | null> | undefined;
    readonly titleOwnership?: 'toolbar' | 'document' | undefined;
    readonly back?: WorkbenchBack | undefined;
    readonly actions?: Value<NoInfer<Data>, BoundedPageActions<Label>> | undefined;
    readonly status?: Value<NoInfer<Data>, StatusSpec | null> | undefined;
    readonly alert?: Value<NoInfer<Data>, AlertSpec<Label> | null> | undefined;
    readonly body: PageBody<NoInfer<Data>, WorkbenchPageSurfaceKind, TabId>;
    readonly freshness?: FreshnessState | undefined;
    readonly errorTitle?: string | undefined;
    readonly retryLabel?: string | undefined;
    readonly scrollRestorationId?: string | undefined;
    readonly facts?: never;
    readonly summary?: never;
    readonly properties?: never;
  };

/**
 * Full-height viewer/inspector page archetype (match replays, trace viewers, interactive canvases).
 * Uses the unified 5-page slot grammar and defaults its inspector rail to closed.
 */
export function WorkbenchPage<Data = void, TabId extends string = string, Label extends string = string>(
  props: WorkbenchPageProps<Data, TabId, Label>,
): ReactNode {
  return (
    <PageHost
      archetype="workbench"
      title={props.title}
      identityStatus={props.identityStatus}
      titleOwnership={props.titleOwnership}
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

/** Internal/low-level scroll region helper for library compositions. */
export function WorkbenchScroll({
  label,
  bleed = 'full',
  children,
  scrollRestorationId,
}: {
  readonly label: string;
  readonly bleed?: SurfaceBleed | undefined;
  readonly children: ReactNode;
  readonly scrollRestorationId?: string;
}): ReactNode {
  const scroll = useScrollTabIndex<HTMLDivElement>();

  return (
    <div
      ref={scroll.ref}
      role="region"
      aria-label={label}
      tabIndex={scroll.tabIndex}
      data-scroll-restoration-id={scrollRestorationId}
      {...stylex.props(styles.scroll)}
    >
      {wrapSurfaceBleed(children, bleed)}
    </div>
  );
}

export function WorkbenchFooter({ children }: { readonly children: ReactNode }): ReactNode {
  return <div {...stylex.props(styles.footer)}>{children}</div>;
}
