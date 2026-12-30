import type { ChangeSummary } from '@mandor/ipc';
import { calendarDayOf, type CalendarDay } from '@mandor/i18n';

/** One line of the timeline: the day a stretch of changes was made in, or a change. */
export type TimelineEntry =
    | { kind: 'day'; key: string; near: CalendarDay['near']; day: string }
    | { kind: 'change'; key: string; change: ChangeSummary };

/** The changes under the day each was made in, newest first as they come. */
export function timelineOf(
    changes: readonly ChangeSummary[],
    now: Date,
    language: string,
): TimelineEntry[] {
    const entries: TimelineEntry[] = [];
    let open: number | undefined;

    for (const change of changes) {
        const { near, start, text } = calendarDayOf(new Date(change.at), now, language);

        if (start !== open) {
            open = start;
            entries.push({ kind: 'day', key: `day:${change.id}`, near, day: text });
        }

        entries.push({ kind: 'change', key: change.id, change });
    }

    return entries;
}
