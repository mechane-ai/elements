import { verifyMechaneDocument, verifyNavigationNoFlash } from './verify-page.ts';
import type { VerifyOptions, VerifyReport } from './verify-page.ts';

export type VerifyRouteDescriptor = { readonly path: string; readonly label?: string | undefined };

export type RenderedRouteHandle = { readonly container: HTMLElement; readonly unmount: () => void | Promise<void> };

export type VerifyMechaneRoutesOptions = {
  readonly routes: ReadonlyArray<VerifyRouteDescriptor>;
  readonly renderRoute: (path: string) => RenderedRouteHandle | Promise<RenderedRouteHandle>;
  readonly verifyOptions?: VerifyOptions | undefined;
  /** When `true`, revisits each route after initial render pass and verifies zero loading/skeleton flash. */
  readonly checkNavigationNoFlash?: boolean | undefined;
  /** Optional flush callback invoked after clicking a tab (for example `() => Promise.resolve()`). */
  readonly flush?: (() => void | Promise<void>) | undefined;
};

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

export type VerifyRoutesReport = {
  readonly isPassed: boolean;
  readonly routesChecked: number;
  readonly tabsChecked: number;
  readonly totalViolations: number;
  readonly results: ReadonlyArray<VerifyRouteResult>;
};

function isVisibleTab(tab: Element): boolean {
  if (tab.closest('[hidden], [aria-hidden="true"]') !== null) {
    return false;
  }

  return tab.getAttribute('disabled') === null && tab.getAttribute('aria-disabled') !== 'true';
}

function isClickableElement(element: Element): element is HTMLElement {
  return 'click' in element && typeof element.click === 'function';
}

/**
 * Iterates every route in `routes`, runs `verifyMechaneDocument` on the rendered container, clicks every `[role="tab"]`
 * and verifies each tab panel, and optionally performs a round-trip revisit pass checking `verifyNavigationNoFlash`.
 */
export async function verifyMechaneRoutes(options: VerifyMechaneRoutesOptions): Promise<VerifyRoutesReport> {
  const draftResults: Array<{
    readonly path: string;
    readonly label: string;
    readonly report: VerifyReport;
    readonly tabs: ReadonlyArray<VerifyRouteTabResult>;
    revisitReport?: VerifyReport | undefined;
  }> = [];

  let tabsChecked = 0;

  for (const route of options.routes) {
    const label = route.label ?? route.path;
    const handle = await options.renderRoute(route.path);

    try {
      const report = verifyMechaneDocument(handle.container, options.verifyOptions);
      const tabElements = Array.from(handle.container.querySelectorAll('[role="tab"]')).filter(isVisibleTab);
      const tabResults: VerifyRouteTabResult[] = [];

      if (tabElements.length > 0) {
        tabsChecked += tabElements.length;
      }

      for (const [index, tab] of tabElements.entries()) {
        if (tab.getAttribute('aria-selected') === 'true') {
          continue;
        }

        if (isClickableElement(tab)) {
          tab.click();
        }

        await options.flush?.();
        await Promise.resolve();

        const tabLabel = tab.textContent.trim() || `Tab ${index + 1}`;
        const tabReport = verifyMechaneDocument(handle.container, options.verifyOptions);

        tabResults.push({ label: tabLabel, report: tabReport });
      }

      draftResults.push({ path: route.path, label, report, tabs: tabResults });
    } finally {
      await handle.unmount();
    }
  }

  if (options.checkNavigationNoFlash === true) {
    for (const result of draftResults) {
      const handle = await options.renderRoute(result.path);

      try {
        result.revisitReport = verifyNavigationNoFlash(handle.container);
      } finally {
        await handle.unmount();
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

  return { isPassed: totalViolations === 0, routesChecked: results.length, tabsChecked, totalViolations, results };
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
