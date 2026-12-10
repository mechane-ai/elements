import { verifyMechaneDocument, verifyNavigationNoFlash } from './verify-page.ts';
import type { VerifyOptions, VerifyReport, VerifyViolation } from './verify-page.ts';

export type VerifyRouteDescriptor = { readonly path: string; readonly label?: string | undefined };

export type RenderedRouteHandle = { readonly container: HTMLElement; readonly unmount: () => void | Promise<void> };

export type VerifyRouteSession = {
  readonly navigate: (path: string) => HTMLElement | Promise<HTMLElement>;
  readonly back?: (() => HTMLElement | Promise<HTMLElement>) | undefined;
  readonly flush?: (() => void | Promise<void>) | undefined;
};

type VerifyMechaneRoutesBaseOptions = {
  readonly routes: ReadonlyArray<VerifyRouteDescriptor>;
  readonly verifyOptions?: VerifyOptions | undefined;
  /** When `true`, revisits each route after initial render pass and verifies zero loading/skeleton flash. */
  readonly checkNavigationNoFlash?: boolean | undefined;
  /** Optional flush callback invoked after clicking a tab or navigating (for example `() => Promise.resolve()`). */
  readonly flush?: (() => void | Promise<void>) | undefined;
};

export type VerifyMechaneRoutesOptions = VerifyMechaneRoutesBaseOptions &
  (
    | {
        readonly renderRoute: (path: string) => RenderedRouteHandle | Promise<RenderedRouteHandle>;
        readonly session?: undefined;
      }
    | { readonly session: VerifyRouteSession; readonly renderRoute?: undefined }
  );

export type VerifyRouteTabResult = { readonly label: string; readonly report: VerifyReport };

export type VerifyRouteResult = {
  readonly path: string;
  readonly label: string;
  readonly report: VerifyReport;
  readonly tabs: ReadonlyArray<VerifyRouteTabResult>;
  readonly revisitReport?: VerifyReport | undefined;
  readonly isPassed: boolean;
  readonly violationCount: number;
};

export type VerifyRoutesCoverage = {
  readonly routesChecked: number;
  readonly tabsChecked: number;
  readonly revisitsChecked: number;
  readonly warnings: ReadonlyArray<string>;
};

export type VerifyRoutesReport = {
  readonly isPassed: boolean;
  readonly routesChecked: number;
  readonly tabsChecked: number;
  readonly totalViolations: number;
  readonly coverage: VerifyRoutesCoverage;
  readonly results: ReadonlyArray<VerifyRouteResult>;
};

function isVisibleElement(element: Element): boolean {
  return element.closest('[hidden], [aria-hidden="true"]') === null;
}

function isDisabledTab(tab: Element): boolean {
  return tab.getAttribute('disabled') !== null || tab.getAttribute('aria-disabled') === 'true';
}

function isEnabledVisibleTab(tab: Element): boolean {
  return isVisibleElement(tab) && !isDisabledTab(tab);
}

function isClickableElement(element: Element): element is HTMLElement {
  return 'click' in element && typeof element.click === 'function';
}

const VISUAL_DATA_CONTENT_SELECTOR =
  'svg, canvas, img, video, table, [role="grid"], [role="img"], [data-mechane-table], [data-mechane-chart], [data-mechane-details], [data-mechane-metric], [data-mechane-empty-state], input, textarea, select, [role="textbox"], [role="combobox"], [role="listbox"]';

function hasVisibleNonEmptyContent(root: Element): boolean {
  if (!isVisibleElement(root)) {
    return false;
  }

  if (
    (typeof root.matches === 'function' && root.matches(VISUAL_DATA_CONTENT_SELECTOR)) ||
    Array.from(root.querySelectorAll(VISUAL_DATA_CONTENT_SELECTOR)).some(isVisibleElement)
  ) {
    return true;
  }

  const rawText = (root.textContent ?? '').trim();

  if (rawText.length === 0) {
    return false;
  }

  const outermostHiddenNodes = Array.from(root.querySelectorAll('[hidden], [aria-hidden="true"]')).filter((el) => {
    let parent = el.parentElement;

    while (parent !== null && parent !== root) {
      if (typeof parent.matches === 'function' && parent.matches('[hidden], [aria-hidden="true"]')) {
        return false;
      }

      parent = parent.parentElement;
    }

    return true;
  });

  const hiddenChars = outermostHiddenNodes.reduce((sum, el) => sum + (el.textContent ?? '').trim().length, 0);

  return rawText.length > hiddenChars;
}

function checkRouteRenderedContent(container: HTMLElement, path: string): ReadonlyArray<VerifyViolation> {
  const pageRoot =
    typeof container.matches === 'function' && container.matches('[data-mechane-page]')
      ? container
      : container.querySelector('[data-mechane-page]');
  const targetRoot = pageRoot ?? container;

  if (hasVisibleNonEmptyContent(targetRoot)) {
    return [];
  }

  return [
    {
      code: 'empty-route-render',
      message: `Route "${path}" rendered no visible text or visual/data content inside ${pageRoot !== null ? '[data-mechane-page]' : 'its container'}. Ensure the route mounted real page content before verification.`,
      selector: '[data-mechane-page]',
    },
  ];
}

function resolvePostClickTab(
  container: HTMLElement,
  originalTab: Element,
  metadata: {
    readonly id: string | null;
    readonly controlsId: string | null;
    readonly label: string;
    readonly index: number;
  },
): Element | null {
  if (container.contains(originalTab)) {
    return originalTab;
  }

  const visibleTabs = Array.from(container.querySelectorAll('[role="tab"]')).filter(isEnabledVisibleTab);

  if (metadata.id !== null && metadata.id.length > 0) {
    const byId = visibleTabs.find((candidate) => candidate.getAttribute('id') === metadata.id);

    if (byId !== undefined) {
      return byId;
    }
  }

  if (metadata.controlsId !== null && metadata.controlsId.length > 0) {
    const byControls = visibleTabs.find((candidate) => candidate.getAttribute('aria-controls') === metadata.controlsId);

    if (byControls !== undefined) {
      return byControls;
    }
  }

  const byLabel = visibleTabs.find((candidate) => (candidate.textContent ?? '').trim() === metadata.label);

  if (byLabel !== undefined) {
    return byLabel;
  }

  return visibleTabs[metadata.index] ?? null;
}

function checkTabTransition(
  container: HTMLElement,
  activeTab: Element | null,
  tabLabel: string,
  controlsId: string | null,
): ReadonlyArray<VerifyViolation> {
  const violations: VerifyViolation[] = [];

  if (activeTab === null || activeTab.getAttribute('aria-selected') !== 'true') {
    violations.push({
      code: 'inert-tab',
      message: `Clicking tab "${tabLabel}" did not change aria-selected to "true". Ensure the tab click handler updates active tab state.`,
      selector: '[role="tab"]',
    });
  }

  if (controlsId !== null && controlsId.length > 0) {
    const targetPanel =
      Array.from(container.querySelectorAll('[id]')).find((node) => node.getAttribute('id') === controlsId) ?? null;

    if (targetPanel === null || !isVisibleElement(targetPanel)) {
      violations.push({
        code: 'inert-tab',
        message: `Clicking tab "${tabLabel}" did not expose its associated panel #${controlsId}. Ensure selecting the tab renders and unhides its controlled tabpanel.`,
        selector: '[role="tabpanel"]',
      });
    } else if (!hasVisibleNonEmptyContent(targetPanel)) {
      violations.push({
        code: 'empty-route-render',
        message: `Clicking tab "${tabLabel}" exposed panel #${controlsId} with no visible text or visual/data content. Ensure selecting the tab renders real panel content.`,
        selector: '[role="tabpanel"]',
      });
    }
  } else {
    const panels = Array.from(container.querySelectorAll('[role="tabpanel"]'));
    const visiblePanels = panels.filter(isVisibleElement);

    if (panels.length > 0 && visiblePanels.length === 0) {
      violations.push({
        code: 'inert-tab',
        message: `Clicking tab "${tabLabel}" left all [role="tabpanel"] elements hidden. Ensure selecting the tab exposes a visible tabpanel.`,
        selector: '[role="tabpanel"]',
      });
    } else if (visiblePanels.length > 0 && !visiblePanels.some(hasVisibleNonEmptyContent)) {
      violations.push({
        code: 'empty-route-render',
        message: `Clicking tab "${tabLabel}" exposed an empty [role="tabpanel"] with no visible text or visual/data content. Ensure selecting the tab renders real panel content.`,
        selector: '[role="tabpanel"]',
      });
    }
  }

  return violations;
}

async function verifyNavigationRailSwitch(
  container: HTMLElement,
  flush: (() => void | Promise<void>) | undefined,
): Promise<ReadonlyArray<VerifyViolation>> {
  const railLinks = Array.from(container.querySelectorAll('[data-mechane-rail] a[href]')).filter(isVisibleElement);

  if (railLinks.length < 2) {
    return [];
  }

  const shell = container.querySelector('[data-mechane-shell][data-mechane-active-area]');
  const initialArea = shell?.getAttribute('data-mechane-active-area') ?? null;
  const inactiveLink = railLinks.find((link) => link.getAttribute('aria-current') !== 'location');

  if (inactiveLink === undefined || !isClickableElement(inactiveLink)) {
    return [];
  }

  inactiveLink.click();
  await flush?.();
  await Promise.resolve();

  const nextShell = container.querySelector('[data-mechane-shell][data-mechane-active-area]');
  const nextArea = nextShell?.getAttribute('data-mechane-active-area') ?? null;
  const nextSidebarArea =
    container.querySelector('[data-mechane-sidebar-area]')?.getAttribute('data-mechane-sidebar-area') ?? null;

  if (initialArea !== null && nextArea === initialArea) {
    return [
      {
        code: 'rail-sidebar-area-mismatch',
        message: `Clicking inactive NavigationRail link "${(inactiveLink.textContent ?? inactiveLink.getAttribute('aria-label') ?? '').trim()}" did not switch active area away from "${initialArea}".`,
        selector: '[data-mechane-rail]',
      },
    ];
  }

  if (nextArea !== null && nextSidebarArea !== null && nextSidebarArea !== nextArea) {
    return [
      {
        code: 'rail-sidebar-area-mismatch',
        message: `After clicking rail link, active area "${nextArea}" disagrees with sidebar area "${nextSidebarArea}".`,
        selector: '[data-mechane-sidebar-area]',
      },
    ];
  }

  return [];
}

async function verifyRenderedRoute(
  container: HTMLElement,
  route: VerifyRouteDescriptor,
  verifyOptions: VerifyOptions | undefined,
  flush: (() => void | Promise<void>) | undefined,
  warnings: string[],
  checkRailInline: boolean,
): Promise<{
  readonly report: VerifyReport;
  readonly tabs: ReadonlyArray<VerifyRouteTabResult>;
  readonly tabsChecked: number;
  readonly hasMultiAreaRail: boolean;
}> {
  const baseReport = verifyMechaneDocument(container, verifyOptions);
  const contentViolations = checkRouteRenderedContent(container, route.path);
  const combinedRouteViolations: VerifyViolation[] = [...baseReport.violations, ...contentViolations];

  // Exercise local tabs FIRST while still mounted on the current route before any rail navigation can unmount them.
  const allVisibleTabs = Array.from(container.querySelectorAll('[role="tab"]')).filter(isVisibleElement);
  const disabledTabCount = allVisibleTabs.filter(isDisabledTab).length;

  if (disabledTabCount > 0) {
    warnings.push(`Route "${route.path}" has ${disabledTabCount} disabled tab(s) that were not exercised.`);
  }

  const tabElements = allVisibleTabs.filter(isEnabledVisibleTab);
  const tabResults: VerifyRouteTabResult[] = [];
  const tabsChecked = tabElements.length;

  for (const [index, tab] of tabElements.entries()) {
    if (tab.getAttribute('aria-selected') === 'true') {
      continue;
    }

    const tabLabel = (tab.textContent ?? '').trim() || `Tab ${index + 1}`;
    const tabId = tab.getAttribute('id');
    const controlsId = tab.getAttribute('aria-controls');

    if (isClickableElement(tab)) {
      tab.click();
    }

    await flush?.();
    await Promise.resolve();

    const postClickTab = resolvePostClickTab(container, tab, { id: tabId, controlsId, label: tabLabel, index });
    const transitionViolations = checkTabTransition(container, postClickTab, tabLabel, controlsId);
    const docReport = verifyMechaneDocument(container, verifyOptions);
    const tabContentViolations = checkRouteRenderedContent(container, `${route.path}#${tabLabel}`);
    const tabViolations = [...transitionViolations, ...docReport.violations, ...tabContentViolations];

    tabResults.push({ label: tabLabel, report: { isPassed: tabViolations.length === 0, violations: tabViolations } });
  }

  const hasMultiAreaRail =
    Array.from(container.querySelectorAll('[data-mechane-rail] a[href]')).filter(isVisibleElement).length >= 2;

  if (checkRailInline && hasMultiAreaRail) {
    const railViolations = await verifyNavigationRailSwitch(container, flush);

    combinedRouteViolations.push(...railViolations);
  }

  const report: VerifyReport = { isPassed: combinedRouteViolations.length === 0, violations: combinedRouteViolations };

  return { report, tabs: tabResults, tabsChecked, hasMultiAreaRail };
}

/**
 * Iterates every route in `routes`, asserts non-empty rendered content, runs `verifyMechaneDocument` on the rendered
 * container, clicks every enabled `[role="tab"]` asserting that `aria-selected="true"` and its associated panel update,
 * and optionally performs a round-trip revisit pass checking `verifyNavigationNoFlash` via either stateless
 * `renderRoute` or a stateful `session` adapter.
 */
export async function verifyMechaneRoutes(options: VerifyMechaneRoutesOptions): Promise<VerifyRoutesReport> {
  const draftResults: Array<{
    readonly path: string;
    readonly label: string;
    report: VerifyReport;
    readonly tabs: ReadonlyArray<VerifyRouteTabResult>;
    readonly hasMultiAreaRail: boolean;
    revisitReport?: VerifyReport | undefined;
  }> = [];

  const warnings: string[] = [];
  const flush = options.flush ?? options.session?.flush;

  let tabsChecked = 0;
  let revisitsChecked = 0;

  if (options.routes.length === 0) {
    warnings.push('No routes were provided to verifyMechaneRoutes.');
  }

  for (const route of options.routes) {
    const label = route.label ?? route.path;

    if (options.session !== undefined) {
      const container = await options.session.navigate(route.path);

      await flush?.();
      await Promise.resolve();

      const checked = await verifyRenderedRoute(container, route, options.verifyOptions, flush, warnings, false);

      tabsChecked += checked.tabsChecked;
      draftResults.push({
        path: route.path,
        label,
        report: checked.report,
        tabs: checked.tabs,
        hasMultiAreaRail: checked.hasMultiAreaRail,
      });
    } else {
      const handle = await options.renderRoute(route.path);

      try {
        const checked = await verifyRenderedRoute(
          handle.container,
          route,
          options.verifyOptions,
          flush,
          warnings,
          true,
        );

        tabsChecked += checked.tabsChecked;
        draftResults.push({
          path: route.path,
          label,
          report: checked.report,
          tabs: checked.tabs,
          hasMultiAreaRail: checked.hasMultiAreaRail,
        });
      } finally {
        await handle.unmount();
      }
    }
  }

  if (options.checkNavigationNoFlash === true) {
    if (options.session !== undefined) {
      if (options.session.back !== undefined && draftResults.length >= 2) {
        for (let index = draftResults.length - 2; index >= 0; index -= 1) {
          const target = draftResults[index];

          if (target === undefined) {
            continue;
          }

          const container = await options.session.back();

          await flush?.();
          await Promise.resolve();
          target.revisitReport = verifyNavigationNoFlash(container);
          revisitsChecked += 1;
        }

        const last = draftResults.at(-1);

        if (last !== undefined) {
          const container = await options.session.navigate(last.path);

          await flush?.();
          await Promise.resolve();
          last.revisitReport = verifyNavigationNoFlash(container);
          revisitsChecked += 1;
        }
      } else {
        if (options.session.back === undefined && draftResults.length >= 2) {
          warnings.push(
            'Stateful session did not provide a back() handler; Back navigation transitions were not exercised.',
          );
        }

        for (const result of draftResults) {
          const container = await options.session.navigate(result.path);

          await flush?.();
          await Promise.resolve();
          result.revisitReport = verifyNavigationNoFlash(container);
          revisitsChecked += 1;
        }
      }
    } else {
      warnings.push('Revisits used stateless renderRoute() remounts rather than a stateful session adapter.');

      for (const result of draftResults) {
        const handle = await options.renderRoute(result.path);

        try {
          result.revisitReport = verifyNavigationNoFlash(handle.container);
          revisitsChecked += 1;
        } finally {
          await handle.unmount();
        }
      }
    }
  } else if (draftResults.length > 0) {
    warnings.push('Navigation revisit no-flash checks were not enabled (pass checkNavigationNoFlash: true).');
  }

  // Run stateful session NavigationRail switch checks after revisit/back checks so rail clicks never corrupt history.
  if (options.session !== undefined) {
    for (const draft of draftResults) {
      if (!draft.hasMultiAreaRail) {
        continue;
      }

      const container = await options.session.navigate(draft.path);

      await flush?.();
      await Promise.resolve();

      const railViolations = await verifyNavigationRailSwitch(container, flush);

      if (railViolations.length > 0) {
        const merged = [...draft.report.violations, ...railViolations];

        draft.report = { isPassed: merged.length === 0, violations: merged };
      }
    }
  }

  const results: ReadonlyArray<VerifyRouteResult> = draftResults.map((item) => {
    const tabViolationCount = item.tabs.reduce((sum, tab) => sum + tab.report.violations.length, 0);
    const revisitViolationCount = item.revisitReport?.violations.length ?? 0;
    const violationCount = item.report.violations.length + tabViolationCount + revisitViolationCount;

    return {
      path: item.path,
      label: item.label,
      report: item.report,
      tabs: item.tabs,
      ...(item.revisitReport !== undefined && { revisitReport: item.revisitReport }),
      isPassed: violationCount === 0,
      violationCount,
    };
  });

  const totalViolations = results.reduce((sum, item) => sum + item.violationCount, 0);
  const coverage: VerifyRoutesCoverage = { routesChecked: results.length, tabsChecked, revisitsChecked, warnings };

  return {
    isPassed: totalViolations === 0,
    routesChecked: results.length,
    tabsChecked,
    totalViolations,
    coverage,
    results,
  };
}

/** Formats a multi-route verification report into a readable summary (empty when passed). */
export function formatVerifyRoutesReport(report: VerifyRoutesReport): string {
  if (report.isPassed) {
    return '';
  }

  const lines: string[] = [
    `mechane route matrix verification failed with ${report.totalViolations} violation(s) across ${report.routesChecked} route(s):`,
  ];

  for (const route of report.results) {
    if (route.isPassed) {
      continue;
    }

    const header = route.label === route.path ? route.path : `${route.label} (${route.path})`;

    lines.push(`\nRoute: ${header}`);

    for (const violation of route.report.violations) {
      lines.push(`  - [${violation.code}] ${violation.message}`);
    }

    for (const tab of route.tabs) {
      for (const violation of tab.report.violations) {
        lines.push(`  - [tab: ${tab.label}] [${violation.code}] ${violation.message}`);
      }
    }

    if (route.revisitReport !== undefined) {
      for (const violation of route.revisitReport.violations) {
        lines.push(`  - [revisit] [${violation.code}] ${violation.message}`);
      }
    }
  }

  return lines.join('\n');
}

/**
 * Runs `verifyMechaneRoutes(options)` and throws a formatted multi-route error if any route, tab, or revisit check
 * reports a violation.
 */
export async function assertMechaneRoutes(options: VerifyMechaneRoutesOptions): Promise<VerifyRoutesReport> {
  const report = await verifyMechaneRoutes(options);

  if (!report.isPassed) {
    throw new Error(formatVerifyRoutesReport(report));
  }

  return report;
}
