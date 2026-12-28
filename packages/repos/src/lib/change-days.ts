import type { ChangeSummary } from '@mandor/ipc';

/** One line of the timeline: the day a stretch of changes was made in, or a change. */
export type TimelineEntry =
    | { kind: 'day'; key: string; near: 'today' | 'yesterday' | null; day: string }
    | { kind: 'change'; key: string; change: ChangeSummary };

const NEAR = ['today', 'yesterday'] as const;

const DAY = 86_400_000;

function startOfDay(date: Date): number {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function dayOf(date: Date, now: Date, language: string): string {
    const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric';

    return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', year }).format(date);
}

/** The changes under the day each was made in, newest first as they come. */
export function timelineOf(
    changes: readonly ChangeSummary[],
    now: Date,
    language: string,
): TimelineEntry[] {
    const entries: TimelineEntry[] = [];
    let open: number | undefined;

    for (const change of changes) {
        const date = new Date(change.at);
        const start = startOfDay(date);

        if (start !== open) {
            const near = NEAR[Math.round((startOfDay(now) - start) / DAY)] ?? null;

            open = start;
            entries.push({
                kind: 'day',
                key: `day:${change.id}`,
                near,
                day: dayOf(date, now, language),
            });
        }

        entries.push({ kind: 'change', key: change.id, change });
    }

    return entries;
}
