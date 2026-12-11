import * as stylex from '@stylexjs/stylex';
import { Heading, Muted, Text } from '../../core/src/index.ts';
import { SkeletonText } from '../../feedback/src/skeleton.tsx';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type { TwoOrThree, Value } from '../../foundations/src/page-types.ts';
import { createSurface, resolveSurfaceRecord } from '../../foundations/src/surface-descriptor.ts';
import type { LeafDocumentSurfaceKind, Surface, SurfaceHostContext } from '../../foundations/src/surface-descriptor.ts';
import { ChartHeaderOwnerContext, TabSoleSurfaceContext } from '../../foundations/src/tab-sole-surface-context.tsx';
import { colors, spacing } from '../../foundations/src/tokens.stylex.ts';
import { wrapSurfaceBleed } from './page-host.tsx';

const styles = stylex.create({
  reading: { display: 'flex', flexDirection: 'column', gap: spacing.md, minWidth: 0 },
  section: { display: 'flex', flexDirection: 'column', gap: spacing.xs, minWidth: 0 },
  sectionsRoot: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0, width: '100%' },
  stackedSection: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  stackedSectionDivider: { borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: colors.line },
});

const SELF_CHART_HEADER_OWNER = { kind: 'self' } as const;

export type ReadingSection<Data = void> = {
  readonly heading?: Value<Data, string> | undefined;
  readonly body: Value<Data, string>;
};

export type ReadingSurfaceSpec<Data = void> = {
  readonly title?: Value<Data, string> | undefined;
  readonly lead?: Value<Data, string | null | undefined> | undefined;
  readonly sections: Value<Data, ReadonlyArray<ReadingSection<Data>>>;
};

/**
 * Creates a reading-width `Surface<'reading', Data>` for calm prose, notes, or guidance without raw JSX layout trees.
 */
export function readingSurface<Data = unknown>(spec: ReadingSurfaceSpec<Data>): Surface<'reading', Data> {
  return createSurface({
    kind: 'reading',
    bleed: 'reading',
    render: (data) => {
      const title = spec.title !== undefined ? resolveValue(spec.title, data) : undefined;
      const lead = spec.lead !== undefined ? resolveValue(spec.lead, data) : undefined;
      const sections = resolveValue(spec.sections, data);

      return (
        <article {...stylex.props(styles.reading)}>
          {title !== undefined && title.trim().length > 0 ? <Heading>{title}</Heading> : null}
          {lead !== undefined && lead !== null && lead.trim().length > 0 ? <Muted>{lead}</Muted> : null}
          {sections.map((section, index) => {
            const heading = section.heading !== undefined ? resolveValue(section.heading, data) : undefined;
            const body = resolveValue(section.body, data);

            return (
              <section key={heading ?? `section-${index}`} {...stylex.props(styles.section)}>
                {heading !== undefined && heading.trim().length > 0 ? <Heading isCompact>{heading}</Heading> : null}
                <Text>{body}</Text>
              </section>
            );
          })}
        </article>
      );
    },
    renderPlaceholder: () => (
      <div {...stylex.props(styles.reading)}>
        <SkeletonText width="24ch" />
        <SkeletonText width="48ch" />
        <SkeletonText width="40ch" />
      </div>
    ),
  });
}

export type SectionsSurfaceSpec<Data = unknown> = {
  /** Strictly 2 or 3 closed leaf document surfaces stacked cleanly inside one page or tab. */
  readonly sections: TwoOrThree<Surface<LeafDocumentSurfaceKind, Data>>;
};

/**
 * Creates a bounded composite `Surface<'sections', Data>` stacking 2–3 closed leaf surfaces vertically with consistent
 * section dividers, per-section bleed ownership, and automatically composed geometry-matched cold-start placeholders.
 */
export function sectionsSurface<Data = unknown>(spec: SectionsSurfaceSpec<Data>): Surface<'sections', Data> {
  if (!Array.isArray(spec.sections) || spec.sections.length < 2 || spec.sections.length > 3) {
    throw new RangeError(
      `sectionsSurface requires 2 or 3 closed child surfaces (received ${Array.isArray(spec.sections) ? spec.sections.length : 'non-array'}).`,
    );
  }

  const records = spec.sections.map((surface) => {
    const record = resolveSurfaceRecord(surface);

    if ((record.kind as string) === 'sections') {
      throw new TypeError('sectionsSurface cannot nest another sectionsSurface; compose 2-3 flat leaf surfaces.');
    }

    return record;
  });

  const renderStacked = (data: Data | undefined, host: SurfaceHostContext, isPlaceholder: boolean) => (
    <div data-mechane-surface="sections" {...stylex.props(styles.sectionsRoot)}>
      {records.map((record, index) => {
        const childHost: SurfaceHostContext = {
          surfaceId: `${host.surfaceId}-section-${index}`,
          owner: 'section',
          isTabSoleSurface: false,
          ...(host.isInspectorRail !== undefined && { isInspectorRail: host.isInspectorRail }),
        };
        const content = isPlaceholder ? record.renderPlaceholder(childHost) : record.render(data as Data, childHost);

        return (
          <ChartHeaderOwnerContext key={childHost.surfaceId} value={SELF_CHART_HEADER_OWNER}>
            <TabSoleSurfaceContext value={false}>
              <section
                data-mechane-section-index={index}
                data-mechane-surface-owner="section"
                data-mechane-surface-kind={record.kind}
                data-mechane-bleed={record.bleed}
                {...stylex.props(styles.stackedSection, index > 0 && styles.stackedSectionDivider)}
              >
                {wrapSurfaceBleed(content, record.bleed)}
              </section>
            </TabSoleSurfaceContext>
          </ChartHeaderOwnerContext>
        );
      })}
    </div>
  );

  return createSurface({
    kind: 'sections',
    bleed: 'full',
    render: (data, host) => renderStacked(data, host, false),
    renderPlaceholder: (host) => renderStacked(undefined, host, true),
  });
}
