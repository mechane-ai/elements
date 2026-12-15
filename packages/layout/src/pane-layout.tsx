import * as stylex from '@stylexjs/stylex';
import { Fragment, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createSurface, resolveSurfaceRecord } from '../../foundations/src/surface-descriptor.ts';
import type { LeafDocumentSurfaceKind, Surface, SurfaceHostContext } from '../../foundations/src/surface-descriptor.ts';
import { ChartHeaderOwnerContext, TabSoleSurfaceContext } from '../../foundations/src/tab-sole-surface-context.tsx';
import { colors, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { Tabs } from '../../navigation/src/tabs.tsx';
import { wrapSurfaceBleed } from './page-host.tsx';
import { Resizable } from './resizable.tsx';

export const paneLayoutLimits = { maxDepth: 4, maxLeaves: 8, minPaneSizePercent: 10 } as const;
const COMPACT_ID = '__compact__';

export type PaneLeafNode = {
  readonly kind: 'pane';
  readonly id: string;
  readonly title: string;
  readonly minSizePercent?: number | undefined;
  /** Hidden panes stay mounted by default. Set false to release their content while inactive. */
  readonly keepMounted?: boolean | undefined;
};

export type PaneTabsNode = {
  readonly kind: 'tabs';
  readonly id: string;
  readonly label: string;
  readonly activePaneId?: string | undefined;
  readonly panes: ReadonlyArray<PaneLeafNode>;
};

export type PaneSplitNode = {
  readonly kind: 'split';
  readonly id: string;
  readonly direction: 'horizontal' | 'vertical';
  /** Relative weights are normalized to percentages of the space available between dividers. */
  readonly weights?: ReadonlyArray<number> | undefined;
  /** Set false to keep the ratios fixed and replace handles with hairline dividers. */
  readonly resizable?: boolean | undefined;
  readonly children: ReadonlyArray<PaneLayoutNode>;
};

export type PaneLayoutNode = PaneLeafNode | PaneTabsNode | PaneSplitNode;

function validWeights(count: number, weights: ReadonlyArray<number>): boolean {
  if (!Array.isArray(weights) || weights.length !== count) return false;
  for (const weight of weights) {
    if (!Number.isFinite(weight) || weight <= 0) return false;
  }
  return true;
}

export function normalizePaneWeights(count: number, weights?: ReadonlyArray<number>): ReadonlyArray<number> {
  if (!Number.isInteger(count) || count < 1) return [];
  const ratios = weights && validWeights(count, weights) ? weights : Array<number>(count).fill(1);
  const total = ratios.reduce((sum, weight) => sum + weight, 0);
  if (!Number.isFinite(total)) {
    // Scale first so even several Number.MAX_VALUE weights have a finite total.
    const largest = ratios.reduce((a, b) => Math.max(a, b));
    return normalizePaneWeights(
      count,
      ratios.map((n) => Math.max(Number.MIN_VALUE, n / largest)),
    );
  }

  const factor = 100 / total;
  const percentages = ratios.map((weight) =>
    Math.max(Number.MIN_VALUE, Number.isFinite(factor) ? weight * factor : (weight / total) * 100),
  );
  const beforeLast = percentages.slice(0, -1).reduce((sum, weight) => sum + weight, 0);
  if (beforeLast + percentages[count - 1]! !== 100 && beforeLast < 100) percentages[count - 1] = 100 - beforeLast;
  return percentages;
}

export function collectPaneLeaves(node: PaneLayoutNode): ReadonlyArray<PaneLeafNode> {
  if (node.kind === 'pane') return [node];
  if (node.kind === 'tabs') return node.panes;
  return node.children.flatMap(collectPaneLeaves);
}

export function validatePaneLayout(node: PaneLayoutNode): string | undefined {
  const ids = new Set<string>();
  let leaves = 0;

  function visit(current: PaneLayoutNode, depth: number): string | undefined {
    if (depth > paneLayoutLimits.maxDepth) return `Pane layouts support at most ${paneLayoutLimits.maxDepth} levels.`;
    if (typeof current?.id !== 'string' || !current.id.trim()) return 'Every pane, tab group and split needs an ID.';
    if (ids.has(current.id)) return `Duplicate pane layout ID “${current.id}”.`;
    ids.add(current.id);

    if (current.kind === 'pane') {
      leaves++;
      return leaves > paneLayoutLimits.maxLeaves
        ? `Pane layouts support at most ${paneLayoutLimits.maxLeaves} panes.`
        : undefined;
    }

    if (current.kind === 'split') {
      if (!Array.isArray(current.children) || current.children.length < 2)
        return 'A split needs at least two children.';
      if (current.weights !== undefined && !validWeights(current.children.length, current.weights)) {
        return 'Give each split child one positive, finite weight.';
      }
    } else if (current.kind === 'tabs') {
      if (!Array.isArray(current.panes) || current.panes.length === 0) return 'A tab group needs at least one pane.';
      if (current.id === COMPACT_ID) return 'The tab group ID “__compact__” is reserved for narrow layouts.';
    } else {
      return 'Expected a pane, split or tab group.';
    }

    for (const child of current.kind === 'split' ? current.children : current.panes) {
      if (current.kind === 'tabs' && child?.kind !== 'pane') return 'Tab groups can only contain panes.';
      const error = visit(child, depth + 1);
      if (error !== undefined) return error;
    }
    return undefined;
  }

  return visit(node, 1);
}

export type PaneSize = { readonly width: number; readonly height: number };
export type PaneRenderContext = { readonly size: PaneSize; readonly isCompact: boolean; readonly isActive: boolean };

export type PaneLayoutProps = {
  readonly layout: PaneLayoutNode;
  readonly label: string;
  readonly renderPane: (pane: PaneLeafNode, context: PaneRenderContext) => ReactNode;
  /** Keys are tab group IDs. The narrow layout uses "__compact__". */
  readonly activeTabs?: Readonly<Record<string, string>> | undefined;
  readonly onActiveTabChange?: ((tabsId: string, paneId: string) => void) | undefined;
  readonly onSplitWeightsChange?: ((splitId: string, weights: ReadonlyArray<number>) => void) | undefined;
  /** Auto mode folds the tree into one tab bar below this container width in pixels. Defaults to 720. */
  readonly collapseWidthPx?: number | undefined;
  readonly mode?: 'auto' | 'split' | 'compact' | undefined;
  /** Only untabbed panes receive an optional title bar. */
  readonly paneHeader?: 'none' | 'minimal' | undefined;
  readonly onPaneResize?: ((paneId: string, size: PaneSize) => void) | undefined;
};

const styles = stylex.create({
  fill: { display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, flex: 1, overflow: 'hidden' },
  root: { height: '100%', width: '100%', color: colors.ink, backgroundColor: colors.surface },
  body: { overflow: 'auto' },
  split: { display: 'flex', position: 'relative', minHeight: 0, minWidth: 0, width: '100%', height: '100%' },
  vertical: { flexDirection: 'column' },
  fixed: (weight: number) => ({ flexGrow: weight, flexBasis: 0 }),
  divider: { flex: '0 0 1px', backgroundColor: colors.line },
  expanded: { position: 'absolute', inset: 0 },
  hidden: { display: 'none' },
  list: { flexShrink: 0 },
  header: {
    flexShrink: 0,
    paddingInline: spacing.md,
    paddingBlock: spacing.xs,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    fontSize: typography.captionSize,
    fontWeight: typography.mediumWeight,
    color: colors.muted,
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    textOverflow: 'ellipsis',
  },
  alert: {
    minWidth: 0,
    minHeight: 0,
    padding: spacing.md,
    color: colors.muted,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
  },
});

function useBoxObserver(active: boolean, onSize: (size: PaneSize) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const measure = useEffectEvent(onSize);
  useEffect(() => {
    if (!active || !ref.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        const { width, height } = entry.contentRect;
        measure({ width, height });
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [active]);
  return ref;
}

function PaneSlot({
  pane,
  isActive,
  isCompact,
  header,
  renderPane,
  onPaneResize,
  compactPanel,
}: Pick<PaneLayoutProps, 'renderPane' | 'onPaneResize'> & {
  readonly pane: PaneLeafNode;
  readonly isActive: boolean;
  readonly isCompact: boolean;
  readonly header: boolean;
  readonly compactPanel?: { readonly 'id': string; readonly 'aria-labelledby': string } | undefined;
}): ReactNode {
  const [size, setSize] = useState<PaneSize>({ width: 0, height: 0 });
  const ref = useBoxObserver(isActive, (next) => {
    if (next.width === size.width && next.height === size.height) return;
    setSize(next);
    onPaneResize?.(pane.id, next);
  });

  return (
    <div
      {...(compactPanel && { ...compactPanel, role: 'tabpanel', tabIndex: 0 })}
      data-mechane-pane-id={pane.id}
      hidden={!isActive}
      inert={!isActive}
      {...stylex.props(styles.fill, !isActive && styles.hidden)}
    >
      {header && <div {...stylex.props(styles.header)}>{pane.title}</div>}
      <div ref={ref} {...stylex.props(styles.fill, styles.body)}>
        {(isActive || pane.keepMounted !== false) && renderPane(pane, { size, isCompact, isActive })}
      </div>
    </div>
  );
}

function paneLabel(node: PaneLayoutNode): string {
  if (node.kind === 'tabs') return node.label;
  if (node.kind === 'pane') return node.title;
  return node.children.map(paneLabel).join(', ');
}

/** Arranges up to eight measured panes. Compact mode preserves the split hierarchy so embedded views keep their DOM. */
export function PaneLayout(props: PaneLayoutProps): ReactNode {
  const {
    layout,
    label,
    mode = 'auto',
    collapseWidthPx = 720,
    activeTabs,
    onActiveTabChange,
    onSplitWeightsChange,
  } = props;
  const id = useId();
  const [width, setWidth] = useState<number>();
  const [tabs, setTabs] = useState<Readonly<Record<string, string>>>({});
  const error = validatePaneLayout(layout);
  const ref = useBoxObserver(mode === 'auto' && error === undefined, (size) => setWidth(size.width));
  if (error !== undefined)
    return (
      <div role="alert" {...stylex.props(styles.alert)}>
        {error}
      </div>
    );

  const isCompact = mode === 'compact' || (mode === 'auto' && width !== undefined && width < collapseWidthPx);
  const leaves = collectPaneLeaves(layout);
  const compactId = activePane(COMPACT_ID, leaves);

  function activePane(group: string, panes: ReadonlyArray<PaneLeafNode>, initial?: string): string {
    const requested = activeTabs?.[group] ?? tabs[group] ?? initial;
    return panes.find((pane) => pane.id === requested)?.id ?? panes[0]!.id;
  }

  function select(group: string, next: string | null): void {
    if (next === null) return;
    if (activeTabs?.[group] === undefined) setTabs((previous) => ({ ...previous, [group]: next }));
    onActiveTabChange?.(group, next);
  }

  function panelIds(pane: PaneLeafNode) {
    const key = encodeURIComponent(pane.id);
    return { 'id': `${id}-panel-${key}`, 'aria-labelledby': `${id}-tab-${key}` };
  }

  function slot(pane: PaneLeafNode, active: boolean, standalone = false): ReactNode {
    return (
      <PaneSlot
        key={pane.id}
        pane={pane}
        isCompact={isCompact}
        isActive={active}
        compactPanel={standalone && isCompact ? panelIds(pane) : undefined}
        header={standalone && !isCompact && props.paneHeader === 'minimal'}
        renderPane={props.renderPane}
        onPaneResize={props.onPaneResize}
      />
    );
  }

  function renderNode(node: PaneLayoutNode): ReactNode {
    if (node.kind === 'pane') return slot(node, !isCompact || node.id === compactId, true);

    if (node.kind === 'tabs') {
      const active = isCompact ? compactId : activePane(node.id, node.panes, node.activePaneId);
      return (
        <Tabs.Root<string>
          value={active}
          onValueChange={(next) => select(node.id, next)}
          {...stylex.props(styles.fill)}
        >
          {!isCompact && (
            <Tabs.List aria-label={node.label} {...stylex.props(styles.list)}>
              {node.panes.map((pane) => (
                <Tabs.Tab key={pane.id} value={pane.id}>
                  {pane.title}
                </Tabs.Tab>
              ))}
            </Tabs.List>
          )}
          {node.panes.map((pane) => (
            <Tabs.Panel
              key={pane.id}
              value={pane.id}
              keepMounted
              {...(isCompact && panelIds(pane))}
              {...stylex.props(styles.fill, pane.id !== active && styles.hidden)}
            >
              {slot(pane, pane.id === active)}
            </Tabs.Panel>
          ))}
        </Tabs.Root>
      );
    }

    const weights = normalizePaneWeights(node.children.length, node.weights);
    const fixed = node.resizable === false;
    const children = node.children.map((child, index) => {
      const previous = node.children[index - 1];
      const visible = !isCompact || collectPaneLeaves(child).some((pane) => pane.id === compactId);
      const content = renderNode(child);
      const paneStyles = stylex.props(
        styles.fill,
        fixed && styles.fixed(weights[index]!),
        isCompact && styles.expanded,
        !visible && styles.hidden,
      );
      const minimum = child.kind === 'pane' ? child.minSizePercent : undefined;
      return (
        <Fragment key={child.id}>
          {previous &&
            !isCompact &&
            (fixed ? (
              <div aria-hidden {...stylex.props(styles.divider)} />
            ) : (
              <Resizable.Handle aria-label={`Resize ${paneLabel(previous)} and ${paneLabel(child)}`} />
            ))}
          {fixed ? (
            <div hidden={!visible} {...paneStyles}>
              {content}
            </div>
          ) : (
            <Resizable.Pane
              id={`${id}-${encodeURIComponent(child.id)}`}
              hidden={!visible}
              initialSizePercent={weights[index]!}
              minimumSizePercent={minimum ?? paneLayoutLimits.minPaneSizePercent}
              {...paneStyles}
            >
              {content}
            </Resizable.Pane>
          )}
        </Fragment>
      );
    });

    if (fixed)
      return (
        <div
          data-mechane-split={node.direction}
          {...stylex.props(styles.split, node.direction === 'vertical' && styles.vertical)}
        >
          {children}
        </div>
      );
    return (
      <Resizable.Root
        orientation={node.direction}
        disabled={isCompact}
        initialSizes={[...weights]}
        onSizesChange={(sizes) => onSplitWeightsChange?.(node.id, normalizePaneWeights(node.children.length, sizes))}
        {...stylex.props(styles.split)}
      >
        {children}
      </Resizable.Root>
    );
  }

  return (
    <div
      ref={ref}
      role="region"
      aria-label={label}
      data-mechane-pane-layout={isCompact ? 'compact' : 'split'}
      {...stylex.props(styles.fill, styles.root)}
    >
      <Tabs.Root<string>
        value={compactId}
        onValueChange={(next) => select(COMPACT_ID, next)}
        {...stylex.props(styles.fill)}
      >
        {isCompact && (
          <Tabs.List aria-label={label} {...stylex.props(styles.list)}>
            {leaves.map((pane) => (
              <Tabs.Tab
                key={pane.id}
                value={pane.id}
                id={panelIds(pane)['aria-labelledby']}
                aria-controls={panelIds(pane).id}
              >
                {pane.title}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        )}
        <div {...stylex.props(styles.fill)}>{renderNode(layout)}</div>
      </Tabs.Root>
    </div>
  );
}

export type PaneSurfaceKind = LeafDocumentSurfaceKind | 'conversation';
export type PaneLayoutSurfaceSpec<Data = unknown> = Omit<PaneLayoutProps, 'renderPane' | 'onPaneResize'> & {
  readonly panes: Readonly<Record<string, Surface<PaneSurfaceKind, Data>>>;
};

export function paneLayoutSurface<Data = unknown>({
  panes,
  ...props
}: PaneLayoutSurfaceSpec<Data>): Surface<'panes', Data> {
  const error = validatePaneLayout(props.layout);
  if (error !== undefined) throw new RangeError(error);
  const records = new Map(
    collectPaneLeaves(props.layout).map((pane) => {
      const surface = panes[pane.id];
      if (!Object.hasOwn(panes, pane.id) || surface === undefined)
        throw new TypeError(`Missing surface for pane “${pane.id}”.`);
      const record = resolveSurfaceRecord(surface);
      if (['panes', 'workbench', 'sections'].includes(record.kind))
        throw new TypeError(`A pane cannot contain a ${record.kind} surface.`);
      return [pane.id, record] as const;
    }),
  );

  function render(host: SurfaceHostContext, state: { data: Data } | null): ReactNode {
    return (
      <PaneLayout
        {...props}
        renderPane={(pane) => {
          const record = records.get(pane.id)!;
          const childHost: SurfaceHostContext = {
            surfaceId: `${host.surfaceId}-pane-${encodeURIComponent(pane.id)}`,
            owner: 'pane',
            isTabSoleSurface: false,
          };
          const content = state === null ? record.renderPlaceholder(childHost) : record.render(state.data, childHost);
          return (
            <ChartHeaderOwnerContext value={{ kind: 'self' }}>
              <TabSoleSurfaceContext value={false}>
                <div
                  data-mechane-block="surface"
                  data-mechane-surface-owner="pane"
                  data-mechane-surface-kind={record.kind}
                  data-mechane-bleed={record.bleed}
                  {...stylex.props(styles.fill, styles.body)}
                >
                  {wrapSurfaceBleed(content, record.bleed)}
                </div>
              </TabSoleSurfaceContext>
            </ChartHeaderOwnerContext>
          );
        }}
      />
    );
  }
  return createSurface({
    kind: 'panes',
    bleed: 'full',
    render: (data, host) => render(host, { data }),
    renderPlaceholder: (host) => render(host, null),
  });
}
