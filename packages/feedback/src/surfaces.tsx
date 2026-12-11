import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type { Value } from '../../foundations/src/page-types.ts';
import { createSurface } from '../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../foundations/src/surface-descriptor.ts';
import { colors, radii, spacing } from '../../foundations/src/tokens.stylex.ts';
import { RunProgressMap } from './run-progress-map.tsx';
import type { RunProgressCohort, RunProgressItem, RunProgressLane, RunProgressSummary } from './run-progress-map.tsx';
import { Skeleton, SkeletonText } from './skeleton.tsx';

const PLACEHOLDER_ROWS = [0, 1, 2, 3] as const;

const styles = stylex.create({
  placeholder: { display: 'flex', flexDirection: 'column', gap: spacing.sm, width: '100%', minWidth: 0 },
  placeholderHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minWidth: 0,
  },
  placeholderList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
    gap: spacing.sm,
    minWidth: 0,
  },
  placeholderTile: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: spacing.xs,
    height: 52,
    paddingInline: spacing.sm,
    boxSizing: 'border-box',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
});

export type RunProgressSurfaceSpec<ParentData = unknown> = {
  readonly title: Value<ParentData, string>;
  readonly locale?: string | undefined;
  readonly plannedTotal: Value<ParentData, number>;
  readonly items?: Value<ParentData, readonly RunProgressItem[] | undefined> | undefined;
  readonly cohorts?: Value<ParentData, readonly RunProgressCohort[] | undefined> | undefined;
  readonly lanes?: Value<ParentData, readonly RunProgressLane[] | undefined> | undefined;
  readonly summary?: Value<ParentData, RunProgressSummary | undefined> | undefined;
  readonly completeSummary?: Value<ParentData, string | undefined> | undefined;
  readonly emptyLabel?: Value<ParentData, string | undefined> | undefined;
};

function RunProgressPlaceholder(): ReactNode {
  return (
    <div aria-hidden data-mechane-placeholder="" {...stylex.props(styles.placeholder)}>
      <div {...stylex.props(styles.placeholderHeader)}>
        <SkeletonText width="18ch" />
        <SkeletonText width="14ch" />
      </div>
      <div {...stylex.props(styles.placeholderList)}>
        {PLACEHOLDER_ROWS.map((slot) => (
          <div key={slot} {...stylex.props(styles.placeholderTile)}>
            <Skeleton width="62%" height={10} />
            <Skeleton width="40%" height={8} />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Creates an inset opaque `Surface<'progress', ParentData>` wrapping `<RunProgressMap />` with automatic sole-tab
 * title coordination and a zero-CLS cold-start placeholder.
 */
export function runProgressSurface<ParentData = unknown>(
  spec: RunProgressSurfaceSpec<ParentData>,
): Surface<'progress', ParentData> {
  const staticTitle = typeof spec.title === 'string' ? spec.title : undefined;

  return createSurface({
    kind: 'progress',
    bleed: 'inset',
    ...(staticTitle !== undefined && { title: staticTitle }),
    render: (parentData, host): ReactNode => {
      const title = resolveValue(spec.title, parentData);
      const plannedTotal = resolveValue(spec.plannedTotal, parentData);
      const items = spec.items !== undefined ? resolveValue(spec.items, parentData) : undefined;
      const cohorts = spec.cohorts !== undefined ? resolveValue(spec.cohorts, parentData) : undefined;
      const lanes = spec.lanes !== undefined ? resolveValue(spec.lanes, parentData) : undefined;
      const summary = spec.summary !== undefined ? resolveValue(spec.summary, parentData) : undefined;
      const completeSummary =
        spec.completeSummary !== undefined ? resolveValue(spec.completeSummary, parentData) : undefined;
      const emptyLabel = spec.emptyLabel !== undefined ? resolveValue(spec.emptyLabel, parentData) : undefined;

      return (
        <RunProgressMap
          title={title}
          hideTitle={host.isTabSoleSurface}
          plannedTotal={plannedTotal}
          {...(spec.locale !== undefined && { locale: spec.locale })}
          {...(items !== undefined && { items })}
          {...(cohorts !== undefined && { cohorts })}
          {...(lanes !== undefined && { lanes })}
          {...(summary !== undefined && { summary })}
          {...(completeSummary !== undefined && { completeSummary })}
          {...(emptyLabel !== undefined && { emptyLabel })}
        />
      );
    },
    renderPlaceholder: () => <RunProgressPlaceholder />,
  });
}
