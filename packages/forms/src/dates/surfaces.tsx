import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { resolveValue } from '../../../foundations/src/page-types.ts';
import type { Value } from '../../../foundations/src/page-types.ts';
import { createSurface } from '../../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../../foundations/src/surface-descriptor.ts';
import { colors, radii, spacing } from '../../../foundations/src/tokens.stylex.ts';
import type { CalendarDate } from './civil.ts';
import { EventMonth } from './event-month.tsx';
import type { EventMonthItem } from './event-month.tsx';

const WEEKDAY_SLOTS = [0, 1, 2, 3, 4, 5, 6] as const;
const WEEK_ROW_SLOTS = [0, 1, 2, 3, 4] as const;

const styles = stylex.create({
  placeholderGrid: {
    width: '100%',
    borderStyle: 'solid',
    borderWidth: '1px',
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  placeholderHeaderRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
    borderBottomStyle: 'solid',
    borderBottomWidth: '1px',
    borderBottomColor: colors.line,
  },
  placeholderWeekday: {
    display: 'flex',
    justifyContent: 'center',
    paddingBlock: spacing.sm,
    paddingInline: spacing.xs,
  },
  placeholderWeekdayBar: { width: '28px', height: '12px', borderRadius: radii.sm, backgroundColor: colors.canvas },
  placeholderWeekRow: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' },
  placeholderDay: {
    display: 'grid',
    alignContent: 'start',
    gap: spacing.xs,
    minHeight: { 'default': '88px', '@media (max-width: 600px)': '52px' },
    padding: spacing.xs,
    borderStyle: 'solid',
    borderWidth: '0 1px 1px 0',
    borderColor: colors.line,
  },
  placeholderDateBar: { width: '20px', height: '12px', borderRadius: radii.sm, backgroundColor: colors.canvas },
  placeholderEventBar: { width: '72%', height: '14px', borderRadius: radii.sm, backgroundColor: colors.canvas },
});

export type CalendarSurfaceSpec<Data = void> = {
  readonly label: Value<Data, string>;
  readonly locale: string;
  readonly timeZone: string;
  readonly today: CalendarDate;
  readonly selected: Value<Data, CalendarDate>;
  readonly weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | undefined;
  readonly itemsByDate: Value<Data, ReadonlyMap<string, ReadonlyArray<EventMonthItem>>>;
  readonly onSelect: (date: CalendarDate) => void;
};

function CalendarSurfacePlaceholder(): ReactNode {
  return (
    <div aria-hidden data-mechane-surface="calendar" {...stylex.props(styles.placeholderGrid)}>
      <div {...stylex.props(styles.placeholderHeaderRow)}>
        {WEEKDAY_SLOTS.map((day) => (
          <div key={day} {...stylex.props(styles.placeholderWeekday)}>
            <span {...stylex.props(styles.placeholderWeekdayBar)} />
          </div>
        ))}
      </div>
      {WEEK_ROW_SLOTS.map((week) => (
        <div key={week} {...stylex.props(styles.placeholderWeekRow)}>
          {WEEKDAY_SLOTS.map((day) => (
            <div key={day} {...stylex.props(styles.placeholderDay)}>
              <span {...stylex.props(styles.placeholderDateBar)} />
              {(week + day) % 3 === 0 ? <span {...stylex.props(styles.placeholderEventBar)} /> : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Creates a full-bleed opaque `Surface<'calendar', Data>` wrapping `EventMonth` with a geometry-matched
 * 7-column month-grid placeholder for cold-start loading.
 */
export function calendarSurface<Data = unknown>(spec: CalendarSurfaceSpec<Data>): Surface<'calendar', Data> {
  return createSurface({
    kind: 'calendar',
    bleed: 'full',
    ...(typeof spec.label === 'string' && { title: spec.label }),
    render: (data) => (
      <EventMonth
        label={resolveValue(spec.label, data)}
        locale={spec.locale}
        timeZone={spec.timeZone}
        today={spec.today}
        selected={resolveValue(spec.selected, data)}
        {...(spec.weekStartsOn !== undefined && { weekStartsOn: spec.weekStartsOn })}
        itemsByDate={resolveValue(spec.itemsByDate, data)}
        onSelect={spec.onSelect}
      />
    ),
    renderPlaceholder: () => <CalendarSurfacePlaceholder />,
  });
}
