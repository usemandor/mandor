import { calendarDayOf, type CalendarDay } from '@mandor/i18n';
import type { HistorySummary } from '@mandor/schema';

/** One line of the list: the day a stretch of sends left in, or a send. */
export type HistoryLine =
    | { kind: 'day'; key: string; near: CalendarDay['near']; day: string }
    | { kind: 'send'; key: string; summary: HistorySummary };

/**
 * The sends under the day each left in, newest first as they come. A day is the one the person
 * lived, not the one of UTC, which is why it is worked out here and not in the file names.
 */
export function historyTimeline(
    summaries: readonly HistorySummary[],
    now: Date,
    language: string,
): HistoryLine[] {
    const lines: HistoryLine[] = [];
    let open: number | undefined;

    for (const summary of summaries) {
        const { near, start, text } = calendarDayOf(new Date(summary.sentAt), now, language);

        if (start !== open) {
            open = start;
            lines.push({ kind: 'day', key: `day:${summary.id}`, near, day: text });
        }

        lines.push({ kind: 'send', key: summary.id, summary });
    }

    return lines;
}
