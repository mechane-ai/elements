/**
 * Automated DOM geometry and editorial-restraint verifier for mechane elements apps. Ships both:
 *
 * - `verifyMechaneDocument(root?, options?)` for synchronous Vitest / JSDOM / Testing Library tests
 * - `verifyMechanePage(page, options?)` for Playwright browser geometry verification
 * - `verifyNavigationNoFlash(root?)` / `assertNoNavigationFlash(root?)` for cached route revisit checks
 */

export type VerifyViolationCode =
  | 'full-bleed-alignment'
  | 'table-in-inset-bleed'
  | 'chart-in-full-bleed'
  | 'detached-query-controls'
  | 'refresh-button-in-toolbar'
  | 'toolbar-wrapped'
  | 'toolbar-badge-soup'
  | 'visible-loading-text'
  | 'raw-snake-case-label'
  | 'table-too-many-columns'
  | 'multiple-metric-grids'
  | 'duplicate-tab-heading'
  | 'metric-detail-too-long'
  | 'too-many-blocks'
  | 'segmented-control-overcrowded'
  | 'table-cell-overflow'
  | 'horizontal-overflow'
  | 'tab-bar-not-top-level'
  | 'flush-tab-to-full-bleed-gap'
  | 'cell-alignment-mismatch'
  | 'table-secondary-too-long'
  | 'nested-page-archetype'
  | 'panel-wrapping-data-surface'
  | 'too-many-toolbar-actions'
  | 'navigation-flash'
  | 'empty-route-render'
  | 'inert-tab'
  | 'unowned-page-content'
  | 'surface-owner-mismatch'
  | 'unexpected-nested-surface'
  | 'chart-header-owner-missing'
  | 'invalid-summary-content'
  | 'rail-sidebar-area-mismatch'
  | 'toolbar-action-appearance'
  | 'raw-toolbar-link';

export type VerifyViolation = {
  readonly code: VerifyViolationCode;
  readonly message: string;
  readonly selector?: string | undefined;
};

export type VerifyReport = { readonly isPassed: boolean; readonly violations: ReadonlyArray<VerifyViolation> };

export type VerifyOptions = {
  /** Maximum outermost content blocks in each visible page, pane or rail (default: 2). */
  readonly maxBlocks?: number | undefined;
  /** Maximum edge delta in CSS pixels for full-bleed and alignment checks (default: 2). */
  readonly edgeTolerancePx?: number | undefined;
  /** Maximum options allowed in one SegmentedControl (default: 4). */
  readonly maxSegmentedOptions?: number | undefined;
  /** Maximum character length allowed in `[data-mechane-table-secondary]` sub-labels (default: 48). */
  readonly maxSecondaryLength?: number | undefined;
  /** Maximum `[data-mechane-page-action]` buttons allowed in one toolbar header (default: 3). */
  readonly maxToolbarActions?: number | undefined;
  /** Maximum visible data columns (`<th>`) allowed in one table (default: 7). */
  readonly maxTableColumns?: number | undefined;
  /** Maximum character length allowed in `[data-mechane-metric-detail]` lines (default: 48). */
  readonly maxMetricDetailLength?: number | undefined;
};

export type VerifyMechanePageOptions = VerifyOptions;

/** Structural subset of Playwright's `Page` required by `verifyMechanePage`. */
export type VerifyPageLike = {
  readonly evaluate: <Arg, Result>(pageFunction: (arg: Arg) => Result, arg: Arg) => Promise<Result>;
};

type BrowserCheckArgs = {
  readonly maxBlocks: number;
  readonly edgeTolerancePx: number;
  readonly cellOverflowTolerancePx: number;
  readonly snippetLimit: number;
  readonly refreshWordsMax: number;
  readonly refreshModifierWordsMin: number;
  readonly segmentedOptionsMin: number;
  readonly segmentedOptionsMax: number;
  readonly maxSecondaryLength: number;
  readonly defaultMaxSecondaryLength: number;
  readonly defaultSentenceSecondaryLength: number;
  readonly maxToolbarActions: number;
  readonly maxToolbarHeightPx: number;
  readonly maxTableColumns: number;
  readonly maxMetricDetailLength: number;
  readonly forbiddenRefreshWords: ReadonlyArray<string>;
  readonly refreshModifierWords: ReadonlyArray<string>;
  readonly forbiddenTableBleeds: ReadonlyArray<string>;
  readonly isLayoutCheck: boolean;
  readonly root?: ParentNode | undefined;
};

const DEFAULT_MAX_BLOCKS = 2;
const DEFAULT_EDGE_TOLERANCE_PX = 2;
const DEFAULT_SEGMENTED_OPTIONS_MIN = 2;
const DEFAULT_SEGMENTED_OPTIONS_MAX = 4;
const DEFAULT_MAX_SECONDARY_LENGTH = 48;
const DEFAULT_SENTENCE_SECONDARY_LENGTH = 36;
const DEFAULT_MAX_TOOLBAR_ACTIONS = 3;
const DEFAULT_MAX_TOOLBAR_HEIGHT_PX = 52;
const DEFAULT_MAX_TABLE_COLUMNS = 7;
const DEFAULT_MAX_METRIC_DETAIL_LENGTH = 48;
const CELL_OVERFLOW_TOLERANCE_PX = 3;
const PREVIEW_MAX_CHARS = 48;
const REFRESH_WORDS_MAX = 3;
const REFRESH_MODIFIER_WORDS_MIN = 2;
const FORBIDDEN_REFRESH_WORDS: ReadonlyArray<string> = ['refresh', 'reload', 'refetch'];
const REFRESH_MODIFIER_WORDS: ReadonlyArray<string> = ['force', 'manual', 'hard', 'full'];
const FORBIDDEN_TABLE_BLEEDS: ReadonlyArray<string> = ['inset', 'reading'];

const NAVIGATION_FLASH_SELECTOR =
  '[data-mechane-read-state="cold"], [aria-busy="true"], [data-mechane-placeholder], [data-mechane-skeleton], [data-skeleton]';
const REAL_CONTENT_SURFACE_SELECTOR =
  'table, [data-mechane-table], [data-mechane-details], [data-mechane-surface], [data-mechane-chart], [data-mechane-block], svg, canvas, img';
const PLACEHOLDER_INDICATOR_SELECTOR = '[data-mechane-placeholder], [data-mechane-skeleton], [data-skeleton]';
const HIDDEN_OR_SR_SELECTOR = '[hidden], [aria-hidden="true"], [data-mechane-sr-only]';

function buildBrowserCheckArgs(
  options: VerifyOptions | undefined,
  isLayoutCheck: boolean,
  root?: ParentNode,
): BrowserCheckArgs {
  return {
    maxBlocks: options?.maxBlocks ?? DEFAULT_MAX_BLOCKS,
    edgeTolerancePx: options?.edgeTolerancePx ?? DEFAULT_EDGE_TOLERANCE_PX,
    cellOverflowTolerancePx: CELL_OVERFLOW_TOLERANCE_PX,
    snippetLimit: PREVIEW_MAX_CHARS,
    refreshWordsMax: REFRESH_WORDS_MAX,
    refreshModifierWordsMin: REFRESH_MODIFIER_WORDS_MIN,
    segmentedOptionsMin: DEFAULT_SEGMENTED_OPTIONS_MIN,
    segmentedOptionsMax: options?.maxSegmentedOptions ?? DEFAULT_SEGMENTED_OPTIONS_MAX,
    maxSecondaryLength: options?.maxSecondaryLength ?? DEFAULT_MAX_SECONDARY_LENGTH,
    defaultMaxSecondaryLength: DEFAULT_MAX_SECONDARY_LENGTH,
    defaultSentenceSecondaryLength: DEFAULT_SENTENCE_SECONDARY_LENGTH,
    maxToolbarActions: options?.maxToolbarActions ?? DEFAULT_MAX_TOOLBAR_ACTIONS,
    maxToolbarHeightPx: DEFAULT_MAX_TOOLBAR_HEIGHT_PX,
    maxTableColumns: options?.maxTableColumns ?? DEFAULT_MAX_TABLE_COLUMNS,
    maxMetricDetailLength: options?.maxMetricDetailLength ?? DEFAULT_MAX_METRIC_DETAIL_LENGTH,
    forbiddenRefreshWords: FORBIDDEN_REFRESH_WORDS,
    refreshModifierWords: REFRESH_MODIFIER_WORDS,
    forbiddenTableBleeds: FORBIDDEN_TABLE_BLEEDS,
    isLayoutCheck,
    root,
  };
}

function runDomChecks(args: BrowserCheckArgs): ReadonlyArray<VerifyViolation> {
  const root: ParentNode = args.root ?? globalThis.document;
  const doc = globalThis.document;
  const win = globalThis.window;
  const forbiddenWords: ReadonlySet<string> = new Set(args.forbiddenRefreshWords);
  const modifierWords: ReadonlySet<string> = new Set(args.refreshModifierWords);
  const forbiddenTableBleeds: ReadonlySet<string> = new Set(args.forbiddenTableBleeds);

  /** Checks genuine visual visibility (ignores `aria-hidden="true"`, which does NOT hide visible chrome). */
  function isVisuallyVisible(element: Element): boolean {
    if (element.closest('[hidden]') !== null) {
      return false;
    }

    if (!args.isLayoutCheck) {
      return true;
    }

    const computed = win.getComputedStyle(element);

    if (computed.display === 'none' || computed.visibility === 'hidden') {
      return false;
    }

    const rect = element.getBoundingClientRect();

    return rect.width > 0 && rect.height > 0;
  }

  function isVisible(element: Element): boolean {
    if (element.closest('[hidden], [aria-hidden="true"]') !== null) {
      return false;
    }

    if (!args.isLayoutCheck) {
      return true;
    }

    const computed = win.getComputedStyle(element);

    if (computed.display === 'none' || computed.visibility === 'hidden') {
      return false;
    }

    const rect = element.getBoundingClientRect();

    return rect.width > 0 && rect.height > 0;
  }

  function isForbiddenRefreshLabel(raw: string): boolean {
    const normalized = raw
      .trim()
      .toLowerCase()
      .replaceAll(/\bre-(fetch|load|fresh)\b/g, 're$1')
      .replaceAll('-', ' ');

    const words = normalized.split(/\s+/).filter((word) => word.length > 0);

    if (words.length === 0 || words.length > args.refreshWordsMax) {
      return false;
    }

    const first = words[0] ?? '';

    if (forbiddenWords.has(first)) {
      return true;
    }

    const second = words[1] ?? '';

    return words.length >= args.refreshModifierWordsMin && modifierWords.has(first) && forbiddenWords.has(second);
  }

  const horizontalViolations: ReadonlyArray<VerifyViolation> =
    args.isLayoutCheck && doc.documentElement.scrollWidth > win.innerWidth + 1
      ? [
          {
            code: 'horizontal-overflow',
            message: `Document scrollWidth (${doc.documentElement.scrollWidth}px) exceeds viewport width (${win.innerWidth}px).`,
          },
        ]
      : [];

  const visibleToolbars = Array.from(root.querySelectorAll('[data-mechane-toolbar]')).filter(isVisible);

  const toolbarRefreshViolations: ReadonlyArray<VerifyViolation> = visibleToolbars.flatMap((toolbar) =>
    Array.from(toolbar.querySelectorAll('button, a'))
      .filter(isVisible)
      .flatMap((control): ReadonlyArray<VerifyViolation> => {
        const candidates = [control.getAttribute('aria-label'), control.getAttribute('title'), control.textContent]
          .map((value) => (value ?? '').trim())
          .filter((value) => value.length > 0);

        const matched = candidates.find(isForbiddenRefreshLabel);

        if (matched === undefined) {
          return [];
        }

        return [
          {
            code: 'refresh-button-in-toolbar',
            message: `Toolbar contains forbidden Refresh control "${matched}". Live reads update automatically; expose Retry only in inline failure states.`,
            selector: '[data-mechane-toolbar]',
          },
        ];
      }),
  );

  const toolbarActionCountViolations: ReadonlyArray<VerifyViolation> = visibleToolbars.flatMap(
    (toolbar): ReadonlyArray<VerifyViolation> => {
      const actions = Array.from(toolbar.querySelectorAll('[data-mechane-page-action]')).filter(
        (node) => isVisible(node) && node.closest('[data-mechane-view-tools]') === null,
      );

      if (actions.length <= args.maxToolbarActions) {
        return [];
      }

      return [
        {
          code: 'too-many-toolbar-actions',
          message: `Toolbar renders ${actions.length} page actions (max ${args.maxToolbarActions}). Collapse secondary actions into a menu action.`,
          selector: '[data-mechane-toolbar]',
        },
      ];
    },
  );

  const toolbarWrappedViolations: ReadonlyArray<VerifyViolation> = args.isLayoutCheck
    ? visibleToolbars.flatMap((toolbar): ReadonlyArray<VerifyViolation> => {
        const rect = toolbar.getBoundingClientRect();

        if (rect.height <= args.maxToolbarHeightPx) {
          return [];
        }

        return [
          {
            code: 'toolbar-wrapped',
            message: `Toolbar height is ${Math.round(rect.height)}px (max ${args.maxToolbarHeightPx}px). Keep the top navbar locked to a single 48px row.`,
            selector: '[data-mechane-toolbar]',
          },
        ];
      })
    : [];

  const toolbarBadgeSoupViolations: ReadonlyArray<VerifyViolation> = visibleToolbars.flatMap((toolbar) =>
    Array.from(toolbar.querySelectorAll('[data-mechane-badge], [data-mechane-status]'))
      .filter((node) => isVisible(node) && node.closest('[data-mechane-freshness]') === null)
      .map((node): VerifyViolation => ({
        code: 'toolbar-badge-soup',
        message: `Toolbar contains forbidden badge/status pill "${node.textContent.trim().slice(0, args.snippetLimit)}". Keep the 48px top navbar free of status/badge soup; move metadata into Details inside the page body.`,
        selector: '[data-mechane-toolbar]',
      })),
  );

  const nestedPageViolations: ReadonlyArray<VerifyViolation> = Array.from(
    root.querySelectorAll<HTMLElement>('[data-mechane-page] [data-mechane-page]'),
  )
    .filter(isVisible)
    .map((nested): VerifyViolation => {
      const outer = nested.parentElement?.closest<HTMLElement>('[data-mechane-page]');
      const outerKind = outer?.dataset['mechanePage'] ?? 'unknown';
      const innerKind = nested.dataset['mechanePage'] ?? 'unknown';

      return {
        code: 'nested-page-archetype',
        message: `Nested page archetype "${innerKind}" rendered inside "${outerKind}". Render one page archetype per route.`,
        selector: '[data-mechane-page] [data-mechane-page]',
      };
    });

  const panelSurfaceSelector =
    '[data-mechane-panel] [data-mechane-table], [data-mechane-panel] [data-mechane-chart], [data-mechane-panel] [data-mechane-surface]';

  const panelSurfaceViolations: ReadonlyArray<VerifyViolation> = Array.from(root.querySelectorAll(panelSurfaceSelector))
    .filter((surface) => {
      if (!isVisible(surface)) {
        return false;
      }

      const panel = surface.closest('[data-mechane-panel]');

      const enclosingSurface = surface.parentElement?.closest(
        '[data-mechane-table], [data-mechane-chart], [data-mechane-surface]',
      );

      if (enclosingSurface === null || enclosingSurface === undefined) {
        return true;
      }

      return panel === null || !panel.contains(enclosingSurface);
    })
    .map((): VerifyViolation => ({
      code: 'panel-wrapping-data-surface',
      message:
        'Data surface (table, chart, or surface block) is wrapped inside a Panel card. Render data surfaces directly inside a page archetype.',
      selector: '[data-mechane-panel]',
    }));

  const tablistInBodyViolations: ReadonlyArray<VerifyViolation> = Array.from(
    root.querySelectorAll('[data-page-viewport] [role="tablist"]'),
  )
    .filter((tablist) => isVisible(tablist) && tablist.closest('[data-mechane-tab-bar="top"]') === null)
    .map((): VerifyViolation => ({
      code: 'tab-bar-not-top-level',
      message:
        'Tablist is rendered inside the scrolling page body instead of the top-level [data-mechane-tab-bar="top"] band. Use WorkspacePage or RecordPage tabs.',
      selector: '[data-page-viewport] [role="tablist"]',
    }));

  const visibleTopTabBars = Array.from(root.querySelectorAll('[data-mechane-tab-bar="top"]')).filter(isVisible);

  const tabBarSiblingViolations: ReadonlyArray<VerifyViolation> = visibleTopTabBars.flatMap(
    (tabBar): ReadonlyArray<VerifyViolation> => {
      let sibling = tabBar.previousElementSibling;

      while (sibling !== null) {
        const isToolbarSibling =
          sibling.matches('[data-mechane-toolbar]') || sibling.querySelector('[data-mechane-toolbar]') !== null;

        if (isVisible(sibling) && !isToolbarSibling) {
          return [
            {
              code: 'tab-bar-not-top-level',
              message:
                'Non-toolbar content appears above [data-mechane-tab-bar="top"]. Keep the top tab bar flush immediately below the page toolbar.',
              selector: '[data-mechane-tab-bar="top"]',
            },
          ];
        }

        sibling = sibling.previousElementSibling;
      }

      return [];
    },
  );

  const mainElement = root.querySelector('main') ?? root.querySelector('[data-page-viewport]');
  const scopeRoot: ParentNode | null = mainElement ?? (args.isLayoutCheck ? null : root);
  const mainRect = args.isLayoutCheck ? mainElement?.getBoundingClientRect() : undefined;

  const flushTabGapViolations: ReadonlyArray<VerifyViolation> = (() => {
    if (!args.isLayoutCheck || scopeRoot === null || visibleTopTabBars.length === 0) {
      return [];
    }

    const tabBar = visibleTopTabBars[0];

    if (tabBar === undefined) {
      return [];
    }

    const activePanel = Array.from(scopeRoot.querySelectorAll('[role="tabpanel"]')).find(isVisible);
    const panelRoot: ParentNode = activePanel ?? scopeRoot;
    const firstBlock = Array.from(panelRoot.querySelectorAll('[data-mechane-block], [data-mechane-bleed]')).find(
      (element) => isVisible(element) && !element.contains(tabBar),
    );

    if (firstBlock === undefined || firstBlock.getAttribute('data-mechane-bleed') !== 'full') {
      return [];
    }

    const tabBarRect = tabBar.getBoundingClientRect();
    const firstSurfaceRect = firstBlock.getBoundingClientRect();
    const gap = Math.abs(firstSurfaceRect.top - tabBarRect.bottom);

    if (gap <= args.edgeTolerancePx) {
      return [];
    }

    return [
      {
        code: 'flush-tab-to-full-bleed-gap',
        message: `Gap of ${Math.round(firstSurfaceRect.top - tabBarRect.bottom)}px between top tab bar and full-bleed surface (tolerance ${args.edgeTolerancePx}px). Full-bleed surfaces must sit flush below the tab bar.`,
        selector: '[data-mechane-bleed="full"]',
      },
    ];
  })();

  const fullBleedViolations: ReadonlyArray<VerifyViolation> =
    !args.isLayoutCheck || mainElement === null || mainRect === undefined
      ? []
      : Array.from(mainElement.querySelectorAll('[data-mechane-bleed="full"]'))
          .filter(isVisible)
          .flatMap((node): ReadonlyArray<VerifyViolation> => {
            const rect = node.getBoundingClientRect();
            const column = node.parentElement?.closest(
              '[data-mechane-primary-column], [data-mechane-surface-owner="workbench"], [data-mechane-inspector], [data-mechane-pane-id]',
            );
            const bounds = column?.getBoundingClientRect() ?? mainRect;
            const leftDelta = Math.abs(rect.left - bounds.left);
            const rightDelta = Math.abs(rect.right - bounds.right);

            if (leftDelta <= args.edgeTolerancePx && rightDelta <= args.edgeTolerancePx) {
              return [];
            }

            return [
              {
                code: 'full-bleed-alignment',
                message: `Full-bleed element is inset by left=${Math.round(leftDelta)}px, right=${Math.round(rightDelta)}px (tolerance ${args.edgeTolerancePx}px).`,
                selector: '[data-mechane-bleed="full"]',
              },
            ];
          });

  const outermostSurfaces =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-surface]')).filter(
          (element) => isVisible(element) && element.parentElement?.closest('[data-mechane-surface]') === null,
        );

  const fallbackBlocks =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-block]')).filter((element) => {
          if (!isVisible(element) || element.matches('[data-mechane-surface]')) {
            return false;
          }

          if (element.parentElement?.closest('[data-mechane-block], [data-mechane-surface]') !== null) {
            return false;
          }

          return !Array.from(element.querySelectorAll('[data-mechane-surface]')).some(isVisible);
        });

  const blocksByRegion = new Map<Element | null, number>();
  for (const block of [...outermostSurfaces, ...fallbackBlocks]) {
    const region = block.closest('aside[data-mechane-surface-owner], [data-mechane-inspector], [data-mechane-pane-id]');
    blocksByRegion.set(region, (blocksByRegion.get(region) ?? 0) + 1);
  }
  const mostBlocks = Math.max(0, ...blocksByRegion.values());

  const blockViolations: ReadonlyArray<VerifyViolation> =
    mostBlocks > args.maxBlocks
      ? [
          {
            code: 'too-many-blocks',
            message: `A single region renders ${mostBlocks} top-level blocks (max ${args.maxBlocks}). Move additional views into WorkspacePage tabs or separate sidebar routes.`,
          },
        ]
      : [];

  const detachedControlViolations: ReadonlyArray<VerifyViolation> =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-collection-controls]'))
          .filter(isVisible)
          .flatMap((bar): ReadonlyArray<VerifyViolation> =>
            bar.closest('[data-mechane-collection-header], [data-mechane-tab-bar="top"]') === null
              ? [
                  {
                    code: 'detached-query-controls',
                    message:
                      'Collection search/filter controls are detached from a collection title header. Use CollectionPage or CollectionSection.',
                    selector: '[data-mechane-collection-controls]',
                  },
                ]
              : [],
          );

  const tableInsetViolations: ReadonlyArray<VerifyViolation> =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-table]'))
          .filter(isVisible)
          .flatMap((table): ReadonlyArray<VerifyViolation> => {
            const insetAncestor = table.closest<HTMLElement>(
              '[data-mechane-bleed="inset"], [data-mechane-bleed="reading"]',
            );

            const bleed = insetAncestor?.dataset['mechaneBleed'] ?? '';

            if (forbiddenTableBleeds.has(bleed)) {
              return [
                {
                  code: 'table-in-inset-bleed',
                  message: `DataTable is rendered inside a "${bleed}" bleed surface. Tables require bleed="full" on every page archetype (including RecordPage).`,
                  selector: '[data-mechane-table]',
                },
              ];
            }

            return [];
          });

  const chartFullBleedViolations: ReadonlyArray<VerifyViolation> =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-chart]'))
          .filter(isVisible)
          .flatMap((chart): ReadonlyArray<VerifyViolation> => {
            const nearestBleed = chart.closest<HTMLElement>('[data-mechane-bleed]');

            if (nearestBleed?.dataset['mechaneBleed'] === 'full') {
              return [
                {
                  code: 'chart-in-full-bleed',
                  message:
                    'Chart figure is rendered directly inside a full-bleed surface. Use chartSurface or place the chart in PageInset.',
                  selector: '[data-mechane-chart]',
                },
              ];
            }

            return [];
          });

  const segmentedViolations: ReadonlyArray<VerifyViolation> =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-segmented-control]'))
          .filter(isVisible)
          .flatMap((group): ReadonlyArray<VerifyViolation> => {
            const radios = group.querySelectorAll('[role="radio"]');

            if (radios.length >= args.segmentedOptionsMin && radios.length <= args.segmentedOptionsMax) {
              return [];
            }

            const message =
              radios.length < args.segmentedOptionsMin
                ? `SegmentedControl renders ${radios.length} option(s) (min ${args.segmentedOptionsMin}). Use a toggle or single action instead.`
                : `SegmentedControl renders ${radios.length} options (max ${args.segmentedOptionsMax}). Use Combobox or SelectControl.`;

            return [{ code: 'segmented-control-overcrowded', message, selector: '[data-mechane-segmented-control]' }];
          });

  const sentenceLimit = Number.isFinite(args.maxSecondaryLength)
    ? args.maxSecondaryLength >= args.defaultMaxSecondaryLength
      ? Math.round((args.maxSecondaryLength * args.defaultSentenceSecondaryLength) / args.defaultMaxSecondaryLength)
      : args.maxSecondaryLength
    : Number.POSITIVE_INFINITY;

  const tableSecondaryViolations: ReadonlyArray<VerifyViolation> =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-table-secondary]'))
          .filter(isVisible)
          .flatMap((node): ReadonlyArray<VerifyViolation> => {
            const text = node.textContent.trim();
            const isTooLong = text.length > args.maxSecondaryLength;
            const hasSentenceProse = text.length > sentenceLimit && /[.,]\s+\S+\s+\S+/.test(text);

            if (!isTooLong && !hasSentenceProse) {
              return [];
            }

            const snippet = text.slice(0, args.snippetLimit);

            return [
              {
                code: 'table-secondary-too-long',
                message: `Table secondary text is too long or prose-like (${text.length} chars, max ${args.maxSecondaryLength}): "${snippet}". Keep secondary values to short identifiers or metadata.`,
                selector: '[data-mechane-table-secondary]',
              },
            ];
          });

  const cellAlignmentViolations: ReadonlyArray<VerifyViolation> =
    !args.isLayoutCheck || scopeRoot === null
      ? []
      : Array.from(
          scopeRoot.querySelectorAll<HTMLElement>(
            'td[data-mechane-table-align="end"], td[data-mechane-table-align="start"]',
          ),
        )
          .filter(isVisible)
          .flatMap((cell): ReadonlyArray<VerifyViolation> => {
            const primary = cell.querySelector('[data-mechane-table-primary]');
            const secondary = cell.querySelector('[data-mechane-table-secondary]');

            if (primary === null || secondary === null) {
              return [];
            }

            if (!isVisible(primary) || !isVisible(secondary)) {
              return [];
            }

            const align = cell.dataset['mechaneTableAlign'] ?? '';
            const primaryRect = primary.getBoundingClientRect();
            const secondaryRect = secondary.getBoundingClientRect();

            const delta =
              align === 'end'
                ? Math.abs(primaryRect.right - secondaryRect.right)
                : Math.abs(primaryRect.left - secondaryRect.left);

            if (delta <= args.edgeTolerancePx) {
              return [];
            }

            const edge = align === 'end' ? 'right' : 'left';

            return [
              {
                code: 'cell-alignment-mismatch',
                message: `Table cell primary and secondary ${edge} edges diverge by ${Math.round(delta)}px for align="${align}" (tolerance ${args.edgeTolerancePx}px).`,
                selector: `td[data-mechane-table-align="${align}"]`,
              },
            ];
          });

  const cellViolations: ReadonlyArray<VerifyViolation> = args.isLayoutCheck
    ? Array.from(root.querySelectorAll('[data-mechane-table] tbody tr'))
        .filter(isVisible)
        .flatMap((row) =>
          Array.from(row.querySelectorAll('td')).flatMap((cell): ReadonlyArray<VerifyViolation> => {
            if (cell.scrollHeight <= cell.clientHeight + args.cellOverflowTolerancePx) {
              return [];
            }

            const snippet = cell.textContent.trim().slice(0, args.snippetLimit);

            return [
              {
                code: 'table-cell-overflow',
                message: `Table cell overflows vertically (scrollHeight=${cell.scrollHeight}px > clientHeight=${cell.clientHeight}px): "${snippet}".`,
                selector: '[data-mechane-table] td',
              },
            ];
          }),
        )
    : [];

  function isSrOnly(element: Element): boolean {
    if (element.closest('[data-mechane-sr-only], [hidden], [aria-hidden="true"]') !== null) {
      return true;
    }

    if (element.tagName.toLowerCase() === 'caption') {
      return true;
    }

    if (args.isLayoutCheck) {
      const computed = win.getComputedStyle(element);

      if (computed.clipPath === 'inset(50%)' || (computed.width === '1px' && computed.height === '1px')) {
        return true;
      }
    }

    return false;
  }

  function ownVisibleText(element: Element): string {
    const childElements = Array.from(element.children);

    if (childElements.length === 0) {
      return element.textContent.trim();
    }

    const hasNestedElementText = childElements.some((child) => child.textContent.trim().length > 0);

    return hasNestedElementText ? '' : element.textContent.trim();
  }

  function collectVisibleElements(container: Element): ReadonlyArray<Element> {
    const collected: Element[] = [];

    function visit(parent: Element): void {
      for (const child of Array.from(parent.children)) {
        if (!isVisible(child) || isSrOnly(child)) {
          continue;
        }

        collected.push(child);
        visit(child);
      }
    }

    visit(container);

    return collected;
  }

  function textExcludingIdentifiers(element: Element): string {
    if (element.matches('code, [data-mechane-identifier]') || isSrOnly(element)) {
      return '';
    }

    const childElements = Array.from(element.children);

    if (childElements.length === 0) {
      return element.textContent;
    }

    const hasExcludedChild = childElements.some(
      (child) =>
        child.matches('code, [data-mechane-identifier]') ||
        child.querySelector('code, [data-mechane-identifier]') !== null,
    );

    if (!hasExcludedChild) {
      return element.textContent;
    }

    return childElements.map((child) => textExcludingIdentifiers(child)).join(' ');
  }

  const loadingTextPattern = /^(?:loading|checking|fetching|initializing)\b/i;

  const pageContainers: ReadonlyArray<Element> = (() => {
    const matched = Array.from(root.querySelectorAll('[data-mechane-page]')).filter(isVisible);

    if (matched.length > 0) {
      return matched;
    }

    return mainElement !== null && isVisible(mainElement) ? [mainElement] : [];
  })();

  const visibleLoadingViolations: ReadonlyArray<VerifyViolation> = pageContainers.flatMap((pageContainer) =>
    collectVisibleElements(pageContainer).flatMap((element): ReadonlyArray<VerifyViolation> => {
      const text = ownVisibleText(element);

      if (text.length === 0 || !loadingTextPattern.test(text)) {
        return [];
      }

      return [
        {
          code: 'visible-loading-text',
          message: `Visible loading text "${text.slice(0, args.snippetLimit)}" rendered inside page. Use geometry-matching placeholders via ReadView instead.`,
          selector: '[data-mechane-page]',
        },
      ];
    }),
  );

  const snakeCasePattern = /\b[a-z]+_[a-z0-9_]+\b/;
  const snakeCaseTargets = Array.from(
    root.querySelectorAll('th, [role="tab"], [data-mechane-badge], [data-mechane-status], nav a, nav button'),
  ).filter(
    (element) =>
      isVisible(element) && !isSrOnly(element) && element.closest('code, [data-mechane-identifier]') === null,
  );

  const rawSnakeCaseViolations: ReadonlyArray<VerifyViolation> = snakeCaseTargets.flatMap(
    (element): ReadonlyArray<VerifyViolation> => {
      const text = textExcludingIdentifiers(element).trim();
      const match = snakeCasePattern.exec(text);

      if (match === null) {
        return [];
      }

      return [
        {
          code: 'raw-snake-case-label',
          message: `Raw snake_case identifier "${match[0]}" rendered as a UI label. Format human-readable labels for headers, tabs, badges, statuses, and navigation.`,
          selector: element.tagName.toLowerCase(),
        },
      ];
    },
  );

  const tableColumnCountViolations: ReadonlyArray<VerifyViolation> =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-table]'))
          .filter(isVisible)
          .flatMap((table): ReadonlyArray<VerifyViolation> => {
            const visibleHeaders = Array.from(table.querySelectorAll('thead th')).filter(
              (th) => isVisible(th) && th.getAttribute('aria-label') !== 'Select',
            );

            if (visibleHeaders.length <= args.maxTableColumns) {
              return [];
            }

            return [
              {
                code: 'table-too-many-columns',
                message: `Table displays ${visibleHeaders.length} visible columns (max ${args.maxTableColumns}). Move secondary attributes to a detail view or hide them in compact viewports.`,
                selector: '[data-mechane-table] thead th',
              },
            ];
          });

  const visibleMetricGrids =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-surface="metrics"]')).filter(isVisible);

  const multipleMetricGridsViolations: ReadonlyArray<VerifyViolation> =
    visibleMetricGrids.length > 1
      ? [
          {
            code: 'multiple-metric-grids',
            message: `Active view renders ${visibleMetricGrids.length} visible MetricGrid surfaces (max 1). Consolidate key numbers into a single summary MetricGrid.`,
            selector: '[data-mechane-surface="metrics"]',
          },
        ]
      : [];

  const duplicateTabHeadingViolations: ReadonlyArray<VerifyViolation> = (() => {
    const activeRoleTab = Array.from(root.querySelectorAll('[role="tab"][aria-selected="true"]')).find(isVisible);
    const activePanel = Array.from(root.querySelectorAll('[role="tabpanel"]')).find(isVisible);
    const activeRouteTab =
      activeRoleTab === undefined
        ? Array.from(root.querySelectorAll('[data-mechane-tab-bar="top"] a[aria-current="page"]')).find(isVisible)
        : undefined;

    const activeTab = activeRoleTab ?? activeRouteTab;
    const bodyContainer: ParentNode | null | undefined =
      activeRoleTab !== undefined ? activePanel : (scopeRoot ?? root.querySelector('[data-mechane-page]'));

    if (activeTab === undefined || bodyContainer === undefined || bodyContainer === null) {
      return [];
    }

    const normalizedTab = activeTab.textContent
      .trim()
      .replace(/\s*\(\d[\d,.]*\)\s*$/, '')
      .trim()
      .toLowerCase();

    if (normalizedTab.length === 0) {
      return [];
    }

    const firstHeading = Array.from(bodyContainer.querySelectorAll('h1, h2, h3, h4, figcaption')).find(
      (heading) =>
        isVisible(heading) &&
        !isSrOnly(heading) &&
        heading.closest('[data-mechane-toolbar], [data-mechane-tab-bar="top"]') === null &&
        heading.textContent.trim().length > 0,
    );

    if (firstHeading === undefined) {
      return [];
    }

    const normalizedHeading = firstHeading.textContent.trim().toLowerCase();

    if (normalizedHeading !== normalizedTab) {
      return [];
    }

    return [
      {
        code: 'duplicate-tab-heading',
        message: `Active tab "${activeTab.textContent.trim()}" repeats its title as the first visible heading inside the tab panel. Host the table or chart as the sole surface of the tab so the tab host owns the heading automatically.`,
        selector: activeRoleTab !== undefined ? '[role="tabpanel"]' : '[data-mechane-tab-bar="top"]',
      },
    ];
  })();

  const metricDetailLengthViolations: ReadonlyArray<VerifyViolation> =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-metric-detail]'))
          .filter(isVisible)
          .flatMap((detail): ReadonlyArray<VerifyViolation> => {
            const text = detail.textContent.trim();

            if (text.length <= args.maxMetricDetailLength) {
              return [];
            }

            return [
              {
                code: 'metric-detail-too-long',
                message: `Metric detail is ${text.length} chars (max ${args.maxMetricDetailLength}): "${text.slice(0, args.snippetLimit)}". Keep metric details concise.`,
                selector: '[data-mechane-metric-detail]',
              },
            ];
          });

  const toolbarActionAppearanceViolations: ReadonlyArray<VerifyViolation> = visibleToolbars.flatMap((toolbar) =>
    Array.from(toolbar.querySelectorAll('a[data-mechane-page-action]'))
      .filter(isVisuallyVisible)
      .flatMap((anchor): ReadonlyArray<VerifyViolation> => {
        if (anchor.getAttribute('data-mechane-action-appearance') === 'button') {
          return [];
        }

        return [
          {
            code: 'toolbar-action-appearance',
            message:
              'Navigation action in page toolbar rendered without standard button chrome. Remove legacy link appearance and use canonical PageAction { kind: "navigation" }.',
            selector: '[data-mechane-toolbar] a[data-mechane-page-action]',
          },
        ];
      }),
  );

  const rawToolbarLinkViolations: ReadonlyArray<VerifyViolation> = (() => {
    const headerContainers = Array.from(
      root.querySelectorAll('[data-mechane-toolbar], [data-mechane-page-header], [data-mechane-page-actions], header'),
    ).filter(isVisuallyVisible);
    const seenAnchors = new Set<Element>();
    const findings: VerifyViolation[] = [];

    for (const container of headerContainers) {
      for (const anchor of Array.from(container.querySelectorAll('a')).filter(isVisuallyVisible)) {
        if (seenAnchors.has(anchor)) {
          continue;
        }

        seenAnchors.add(anchor);

        const isOwnedToolbarLink =
          anchor.matches(
            '[data-mechane-page-action], [data-mechane-breadcrumb], [data-mechane-brand], [data-mechane-back-link], [data-mechane-button], [data-mechane-skip-link]',
          ) ||
          anchor.getAttribute('data-mechane-action-appearance') === 'button' ||
          anchor.closest(
            'nav[aria-label="Breadcrumb"], [data-mechane-breadcrumb], [data-mechane-brand], [data-mechane-tab-bar], [data-mechane-skip-link]',
          ) !== null;

        if (!isOwnedToolbarLink) {
          findings.push({
            code: 'raw-toolbar-link',
            message: `Raw anchor "${(anchor.textContent ?? '').trim().slice(0, args.snippetLimit)}" rendered inside a page header or toolbar. Use canonical PageAction { kind: "navigation" } or PageHost back/breadcrumbs instead of raw <a> elements.`,
            selector: '[data-mechane-toolbar] a, header a',
          });
        }
      }
    }

    return findings;
  })();

  const railSidebarAreaViolations: ReadonlyArray<VerifyViolation> = Array.from(
    root.querySelectorAll('[data-mechane-shell][data-mechane-active-area]'),
  ).flatMap((shell): ReadonlyArray<VerifyViolation> => {
    const activeArea = shell.getAttribute('data-mechane-active-area');
    const visibleSidebarAreas = Array.from(shell.querySelectorAll('[data-mechane-sidebar-area]')).filter(
      isVisuallyVisible,
    );

    if (visibleSidebarAreas.length > 1) {
      return [
        {
          code: 'rail-sidebar-area-mismatch',
          message: `Shell rendered ${visibleSidebarAreas.length} visible sidebar areas simultaneously. Couple rail and sidebar via AppShell navigation={{ kind: "areas", ... }} or MechaneApp.`,
          selector: '[data-mechane-sidebar-area]',
        },
      ];
    }

    const activeSidebar = visibleSidebarAreas[0];

    if (
      activeArea !== null &&
      activeSidebar !== undefined &&
      activeSidebar.getAttribute('data-mechane-sidebar-area') !== activeArea
    ) {
      return [
        {
          code: 'rail-sidebar-area-mismatch',
          message: `Active rail area "${activeArea}" disagrees with rendered sidebar area "${activeSidebar.getAttribute('data-mechane-sidebar-area')}".`,
          selector: '[data-mechane-sidebar-area]',
        },
      ];
    }

    return [];
  });

  const chartHeaderOwnerViolations: ReadonlyArray<VerifyViolation> =
    scopeRoot === null
      ? []
      : Array.from(scopeRoot.querySelectorAll('[data-mechane-chart]'))
          .filter(isVisuallyVisible)
          .flatMap((figure): ReadonlyArray<VerifyViolation> => {
            const owner = figure.getAttribute('data-mechane-chart-header-owner');

            if (owner === 'host') {
              const insideRealHost =
                figure.closest('[role="tabpanel"], [data-mechane-tab-bar], [data-mechane-figure]') !== null;

              if (!insideRealHost) {
                return [
                  {
                    code: 'chart-header-owner-missing',
                    message:
                      'Chart suppressed its own title claiming host ownership outside a real tabpanel or figure host.',
                    selector: '[data-mechane-chart]',
                  },
                ];
              }

              const labelledBy = (figure.getAttribute('aria-labelledby') ?? '').trim();

              if (labelledBy.length === 0) {
                return [
                  {
                    code: 'chart-header-owner-missing',
                    message:
                      'Host-owned chart suppressed its own title without an aria-labelledby reference to a visible heading or tab.',
                    selector: '[data-mechane-chart]',
                  },
                ];
              }

              const refIds = labelledBy.split(/\s+/).filter((id) => id.length > 0);
              const idNodes = Array.from(root.querySelectorAll('[id]'));
              const resolvedTargets = refIds
                .map((id) => idNodes.find((node) => node.getAttribute('id') === id) ?? null)
                .filter((node): node is Element => node !== null);
              const hasValidOwnerElement = resolvedTargets.some(
                (target) =>
                  isVisuallyVisible(target) &&
                  target.matches('h1, h2, h3, h4, h5, h6, [role="tab"], [data-mechane-tab], a[aria-current="page"]') &&
                  !target.matches('[data-mechane-sr-only]') &&
                  target.closest('[data-mechane-sr-only]') === null &&
                  (target.textContent ?? '').trim().length > 0,
              );

              if (!hasValidOwnerElement) {
                return [
                  {
                    code: 'chart-header-owner-missing',
                    message: `Host-owned chart references aria-labelledby="${labelledBy}", which does not resolve to a visible heading or tab element.`,
                    selector: '[data-mechane-chart]',
                  },
                ];
              }

              return [];
            }

            const caption = figure.querySelector('figcaption');
            const captionText = caption?.textContent.trim() ?? '';

            if (caption === null || !isVisuallyVisible(caption) || captionText.length === 0) {
              return [
                {
                  code: 'chart-header-owner-missing',
                  message:
                    'Standalone chart is missing a visible title header bar. Standalone charts must render ChartHeading.',
                  selector: '[data-mechane-chart]',
                },
              ];
            }

            return [];
          });

  const surfaceOwnershipViolations: ReadonlyArray<VerifyViolation> =
    scopeRoot === null
      ? []
      : (() => {
          const findings: VerifyViolation[] = [];
          const validOwners = new Set(['page', 'tab', 'section', 'pane', 'workbench', 'inspector', 'read-view']);
          const validNestedPairs = new Set([
            'workbench:panes',
            'panes:viewport',
            'panes:chart',
            'panes:collection',
            'panes:detail',
            'panes:metrics',
            'panes:progress',
            'panes:form',
            'panes:reading',
            'panes:calendar',
            'panes:content',
            'panes:conversation',
            'workbench:viewport',
            'workbench:chart',
            'workbench:collection',
            'workbench:reading',
            'workbench:detail',
            'workbench:conversation',
            'workbench:content',
            'sections:collection',
            'sections:chart',
            'sections:detail',
            'sections:metrics',
            'sections:progress',
            'sections:form',
            'sections:reading',
            'sections:calendar',
            'sections:viewport',
            'sections:content',
          ]);

          const surfaceBlocks = Array.from(scopeRoot.querySelectorAll('[data-mechane-block="surface"]')).filter(
            isVisuallyVisible,
          );

          for (const block of surfaceBlocks) {
            const owner = block.getAttribute('data-mechane-surface-owner');

            if (owner !== null && !validOwners.has(owner)) {
              findings.push({
                code: 'surface-owner-mismatch',
                message: `Surface block declares unrecognized owner "${owner}".`,
                selector: '[data-mechane-block="surface"]',
              });
            }
          }

          const ownedSurfaces = Array.from(scopeRoot.querySelectorAll('[data-mechane-surface-kind]')).filter(
            isVisuallyVisible,
          );

          for (const surface of ownedSurfaces) {
            const parentSurface = surface.parentElement?.closest('[data-mechane-surface-kind]');

            if (parentSurface !== null && parentSurface !== undefined) {
              const parentKind = parentSurface.getAttribute('data-mechane-surface-kind') ?? '';
              const childKind = surface.getAttribute('data-mechane-surface-kind') ?? '';

              if (!validNestedPairs.has(`${parentKind}:${childKind}`)) {
                findings.push({
                  code: 'unexpected-nested-surface',
                  message: `Surface "${childKind}" is nested inside "${parentKind}". Move secondary views into tabs or separate routes.`,
                  selector: `[data-mechane-surface-kind="${childKind}"]`,
                });
              }
            }
          }

          const summaryBlocks = Array.from(scopeRoot.querySelectorAll('[data-mechane-block="summary"]')).filter(
            isVisuallyVisible,
          );

          for (const summary of summaryBlocks) {
            const hasMetricOrFact = summary.querySelector('[data-mechane-metric], [data-mechane-fact-list]') !== null;

            if (!hasMetricOrFact) {
              findings.push({
                code: 'invalid-summary-content',
                message:
                  'Summary slot contains arbitrary non-metric content (e.g. a lone warning badge strip). Use typed facts or metricsSurface instead.',
                selector: '[data-mechane-block="summary"]',
              });
            }
          }

          const OWNED_CONTENT_SELECTOR =
            '[data-mechane-block], [data-mechane-surface-owner], [data-mechane-surface], [data-mechane-identity-band], [data-mechane-alert-band], [data-mechane-focus-header], [data-mechane-toolbar], [data-mechane-tab-bar], [data-mechane-table], [data-mechane-chart], [data-mechane-details], [data-mechane-placeholder], [data-mechane-skeleton], [role="alert"], [aria-busy="true"]';
          const OWNED_LEAF_SELECTOR = OWNED_CONTENT_SELECTOR + ', [data-mechane-sr-only]';
          const PAGE_SLOT_SELECTOR =
            '[role="tabpanel"], [data-mechane-tab-panel], [data-mechane-page-body], [data-page-viewport], [data-mechane-read-state]';
          const OWNED_DESCENDANT_SELECTOR = OWNED_CONTENT_SELECTOR + ', [data-mechane-page]';

          function hasVisibleElementContent(element: Element): boolean {
            return (
              (element.textContent ?? '').trim().length > 0 ||
              element.querySelector('table, svg, canvas, img, form, input, button') !== null
            );
          }

          function hasDirectNonEmptyText(element: Element): boolean {
            const withChildNodes = element as {
              readonly childNodes?: ArrayLike<{ readonly nodeType?: number; readonly textContent?: string | null }>;
            };

            if (withChildNodes.childNodes === undefined) {
              return false;
            }

            return Array.from(withChildNodes.childNodes).some(
              (childNode) => childNode.nodeType === 3 && (childNode.textContent ?? '').trim().length > 0,
            );
          }

          const checkedContainers = new Set<Element>();

          function checkOwnedChildren(container: Element, selectorLabel: string): void {
            if (checkedContainers.has(container)) {
              return;
            }

            checkedContainers.add(container);

            if (hasDirectNonEmptyText(container)) {
              findings.push({
                code: 'unowned-page-content',
                message:
                  'Unowned text content detected directly inside a page container. Compose pages exclusively from closed Surface descriptors.',
                selector: selectorLabel,
              });
            }

            for (const child of Array.from(container.children).filter(isVisuallyVisible)) {
              if (child.matches('[data-mechane-page]') || child.matches(OWNED_LEAF_SELECTOR)) {
                continue;
              }

              if (child.matches(PAGE_SLOT_SELECTOR)) {
                if (child.querySelector(OWNED_DESCENDANT_SELECTOR) !== null) {
                  checkOwnedChildren(child, selectorLabel);
                } else if (hasVisibleElementContent(child)) {
                  findings.push({
                    code: 'unowned-page-content',
                    message:
                      'Unowned content detected inside page body/tab slot. Compose pages exclusively from closed Surface descriptors.',
                    selector: selectorLabel,
                  });
                }

                continue;
              }

              if (child.querySelector(OWNED_DESCENDANT_SELECTOR) !== null) {
                // Recurse into transparent wrappers rather than trusting them because of a descendant marker.
                checkOwnedChildren(child, selectorLabel);
                continue;
              }

              if (hasVisibleElementContent(child)) {
                findings.push({
                  code: 'unowned-page-content',
                  message:
                    'Unowned content detected alongside owned page surfaces. Compose pages exclusively from closed Surface descriptors.',
                  selector: selectorLabel,
                });
              }
            }
          }

          const mainElements: Element[] = [];

          if (
            'matches' in root &&
            typeof (root as Element).matches === 'function' &&
            (root as Element).matches('main') &&
            isVisuallyVisible(root as Element)
          ) {
            mainElements.push(root as Element);
          }

          for (const candidate of Array.from(root.querySelectorAll('main')).filter(isVisuallyVisible)) {
            if (!mainElements.includes(candidate)) {
              mainElements.push(candidate);
            }
          }

          for (const main of mainElements) {
            const hasPageRoot =
              main.matches('[data-mechane-page]') ||
              Array.from(main.querySelectorAll('[data-mechane-page]')).some(isVisuallyVisible);

            if (!hasPageRoot) {
              if (hasVisibleElementContent(main)) {
                findings.push({
                  code: 'unowned-page-content',
                  message:
                    'Rendered <main> contains visible content without a @mechane-ai/elements page archetype ([data-mechane-page]). Compose every route with WorkspacePage, CollectionPage, RecordPage, WorkbenchPage, or FocusPage.',
                  selector: 'main',
                });
              }
            } else if (!main.matches('[data-mechane-page]')) {
              checkOwnedChildren(main, 'main');
            }
          }

          const pageRoots: Element[] = [];

          if (
            'matches' in scopeRoot &&
            typeof (scopeRoot as Element).matches === 'function' &&
            (scopeRoot as Element).matches('[data-mechane-page]') &&
            isVisuallyVisible(scopeRoot as Element)
          ) {
            pageRoots.push(scopeRoot as Element);
          }

          for (const candidate of Array.from(scopeRoot.querySelectorAll('[data-mechane-page]')).filter(
            isVisuallyVisible,
          )) {
            if (!pageRoots.includes(candidate)) {
              pageRoots.push(candidate);
            }
          }

          for (const page of pageRoots) {
            const hasOwnedSurface =
              page.querySelector(
                '[data-mechane-surface-owner], [data-mechane-block], [data-mechane-surface], [data-mechane-table], [data-mechane-chart]',
              ) !== null;

            if (!hasOwnedSurface) {
              continue;
            }

            checkOwnedChildren(page, '[data-mechane-page]');
          }

          return findings;
        })();

  return [
    ...horizontalViolations,
    ...toolbarRefreshViolations,
    ...toolbarActionCountViolations,
    ...toolbarWrappedViolations,
    ...toolbarBadgeSoupViolations,
    ...toolbarActionAppearanceViolations,
    ...rawToolbarLinkViolations,
    ...railSidebarAreaViolations,
    ...chartHeaderOwnerViolations,
    ...surfaceOwnershipViolations,
    ...nestedPageViolations,
    ...panelSurfaceViolations,
    ...tablistInBodyViolations,
    ...tabBarSiblingViolations,
    ...flushTabGapViolations,
    ...fullBleedViolations,
    ...blockViolations,
    ...detachedControlViolations,
    ...tableInsetViolations,
    ...chartFullBleedViolations,
    ...segmentedViolations,
    ...tableSecondaryViolations,
    ...cellAlignmentViolations,
    ...cellViolations,
    ...visibleLoadingViolations,
    ...rawSnakeCaseViolations,
    ...tableColumnCountViolations,
    ...multipleMetricGridsViolations,
    ...duplicateTabHeadingViolations,
    ...metricDetailLengthViolations,
  ];
}

/**
 * Synchronously checks structural mechane elements invariants inside a rendered `Document` or container element (e.g.
 * Vitest + JSDOM + Testing Library) without requiring a real browser layout engine.
 */
export function verifyMechaneDocument(root?: ParentNode, options?: VerifyOptions): VerifyReport {
  const violations = runDomChecks(buildBrowserCheckArgs(options, false, root));

  return { isPassed: violations.length === 0, violations };
}

/** Evaluates live mechane elements layout, alignment, density, and toolbar invariants in a rendered browser page. */
export async function verifyMechanePage(page: VerifyPageLike, options?: VerifyOptions): Promise<VerifyReport> {
  const violations = await page.evaluate(runDomChecks, buildBrowserCheckArgs(options, true));

  return { isPassed: violations.length === 0, violations };
}

function hasRenderedRealContent(node: Element): boolean {
  const hasVisiblePlaceholder = Array.from(node.querySelectorAll(PLACEHOLDER_INDICATOR_SELECTOR)).some(
    (child) => child.closest('[hidden], [aria-hidden="true"]') === null,
  );

  if (hasVisiblePlaceholder) {
    return false;
  }

  const hasVisibleSurface = Array.from(node.querySelectorAll(REAL_CONTENT_SURFACE_SELECTOR)).some(
    (child) => child.closest('[hidden], [aria-hidden="true"]') === null,
  );

  if (hasVisibleSurface) {
    return true;
  }

  const rawText = (node.textContent ?? '').trim();

  if (rawText.length === 0) {
    return false;
  }

  const outermostHiddenNodes = Array.from(node.querySelectorAll(HIDDEN_OR_SR_SELECTOR)).filter((el) => {
    let parent = el.parentElement;

    while (parent !== null && parent !== node) {
      if (parent.matches(HIDDEN_OR_SR_SELECTOR)) {
        return false;
      }

      parent = parent.parentElement;
    }

    return true;
  });

  const hiddenChars = outermostHiddenNodes.reduce((sum, el) => sum + (el.textContent ?? '').trim().length, 0);

  return rawText.length > hiddenChars;
}

/**
 * Call after access is confirmed for a reusable cached result. A required access check may legitimately be cold.
 * A cold placeholder or busy region without retained content then indicates a navigation flash.
 */
export function verifyNavigationNoFlash(root?: ParentNode): VerifyReport {
  const container: ParentNode = root ?? globalThis.document;
  const candidateNodes: HTMLElement[] = [];

  if ('matches' in container && typeof container.matches === 'function') {
    if (container.matches(NAVIGATION_FLASH_SELECTOR)) {
      candidateNodes.push(container as unknown as HTMLElement);
    }
  } else if ('dataset' in container && typeof container.dataset === 'object' && container.dataset !== null) {
    const rootElement = container as unknown as HTMLElement;
    const rootDataset = rootElement.dataset;

    if (
      rootDataset['mechaneReadState'] === 'cold' ||
      Object.hasOwn(rootDataset, 'mechanePlaceholder') ||
      Object.hasOwn(rootDataset, 'mechaneSkeleton') ||
      Object.hasOwn(rootDataset, 'skeleton') ||
      (typeof rootElement.getAttribute === 'function' && rootElement.getAttribute('aria-busy') === 'true')
    ) {
      candidateNodes.push(rootElement);
    }
  }

  candidateNodes.push(...Array.from(container.querySelectorAll<HTMLElement>(NAVIGATION_FLASH_SELECTOR)));

  const flashCandidates = candidateNodes.filter((node) => {
    if (typeof node.closest === 'function') {
      return node.closest('[hidden], [aria-hidden="true"]') === null;
    }

    return true;
  });

  const violations: VerifyViolation[] = [];

  for (const node of flashCandidates) {
    const ownReadState =
      (typeof node.getAttribute === 'function' ? node.getAttribute('data-mechane-read-state') : null) ??
      node.dataset?.['mechaneReadState'] ??
      null;

    if (ownReadState === 'cold') {
      violations.push({
        code: 'navigation-flash',
        message:
          'Navigation revisit flashed cold read state [data-mechane-read-state="cold"]. Check for a reusable result after verifying access.',
        selector: '[data-mechane-read-state="cold"]',
      });
      continue;
    }

    const isPlaceholder =
      Object.hasOwn(node.dataset, 'mechanePlaceholder') ||
      Object.hasOwn(node.dataset, 'mechaneSkeleton') ||
      Object.hasOwn(node.dataset, 'skeleton');

    if (isPlaceholder) {
      const indicator = Object.hasOwn(node.dataset, 'mechanePlaceholder') ? '[data-mechane-placeholder]' : 'skeleton';

      violations.push({
        code: 'navigation-flash',
        message: `Navigation revisit flashed loading indicator ${indicator}. Check for a reusable result after verifying access.`,
        selector: NAVIGATION_FLASH_SELECTOR,
      });
      continue;
    }

    if (node.getAttribute('aria-busy') === 'true') {
      const readStateHost = node.closest('[data-mechane-read-state]');
      const hostReadState = readStateHost?.getAttribute('data-mechane-read-state');

      if (hostReadState === 'retained' || hostReadState === 'ready') {
        continue;
      }

      if (hostReadState === 'cold' && readStateHost !== node) {
        continue;
      }

      if (hasRenderedRealContent(node)) {
        continue;
      }

      violations.push({
        code: 'navigation-flash',
        message:
          'Navigation revisit flashed loading indicator [aria-busy="true"] without retained/ready content. Check for a reusable result after verifying access.',
        selector: NAVIGATION_FLASH_SELECTOR,
      });
    }
  }

  return { isPassed: violations.length === 0, violations };
}

/**
 * Throws an error with formatted details if revisiting a previously loaded route flashes any loading indicator
 * (`[aria-busy="true"]`, `[data-mechane-placeholder]`, or skeleton placeholders).
 */
export function assertNoNavigationFlash(root?: ParentNode): void {
  const report = verifyNavigationNoFlash(root);

  if (!report.isPassed) {
    throw new Error(formatVerifyReport(report));
  }
}

/** Formats a verification report into a readable multi-line summary (empty when passed). */
export function formatVerifyReport(report: VerifyReport): string {
  if (report.isPassed) {
    return '';
  }

  const summary = report.violations.map((violation) => `- [${violation.code}] ${violation.message}`).join('\n');

  return `mechane page verification failed with ${report.violations.length} violation(s):\n${summary}`;
}
