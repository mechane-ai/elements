import * as stylex from '@stylexjs/stylex';
import { Heading, Muted, Text } from '../../core/src/index.ts';
import { SkeletonText } from '../../feedback/src/skeleton.tsx';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type { Value } from '../../foundations/src/page-types.ts';
import { createSurface } from '../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../foundations/src/surface-descriptor.ts';
import { spacing } from '../../foundations/src/tokens.stylex.ts';

const styles = stylex.create({
  reading: { display: 'flex', flexDirection: 'column', gap: spacing.md, minWidth: 0 },
  section: { display: 'flex', flexDirection: 'column', gap: spacing.xs, minWidth: 0 },
});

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
