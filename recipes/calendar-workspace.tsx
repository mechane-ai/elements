import { detailItems, detailsSurface } from '@mechane-ai/elements/collections';
import { calendarSurface, serializeCalendarDate } from '@mechane-ai/elements/forms/dates';
import type { EventMonthProps } from '@mechane-ai/elements/forms/dates';
import { WorkspacePage } from '@mechane-ai/elements/layout';

/**
 * Keep a month grid flush with the workspace edges inside a closed `calendarSurface`, paired with selected-day facts
 * and a `detailsSurface` properties rail showing the selected day's full event names. The caller supplies the events
 * and controls the selected civil date.
 */
export function CalendarWorkspace(calendar: EventMonthProps) {
  const date = serializeCalendarDate(calendar.selected);
  const selected = new Date(`${date}T00:00:00Z`);

  const month = new Intl.DateTimeFormat(calendar.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    selected,
  );

  const day = new Intl.DateTimeFormat(calendar.locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(selected);

  const events = calendar.itemsByDate.get(date) ?? [];

  return (
    <WorkspacePage
      title={`Calendar · ${month}`}
      body={{
        kind: 'single',
        facts: [
          { label: 'Selected day', value: day },
          { label: 'Events', value: events.length },
        ],
        properties: detailsSurface({
          fields:
            events.length === 0
              ? [detailItems.text(day, 'No events on this day.')]
              : events.map((event, index) => detailItems.text(index === 0 ? day : `Event ${index + 1}`, event.label)),
        }),
        surface: calendarSurface({
          label: calendar.label,
          locale: calendar.locale,
          timeZone: calendar.timeZone,
          today: calendar.today,
          selected: calendar.selected,
          ...(calendar.weekStartsOn !== undefined && { weekStartsOn: calendar.weekStartsOn }),
          itemsByDate: calendar.itemsByDate,
          onSelect: calendar.onSelect,
        }),
      }}
    />
  );
}
