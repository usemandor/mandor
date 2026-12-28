import type { HistoryEntry, HttpResponse } from '@mandor/schema';

/** The answer a stored send got, whole or cut, or nothing when it ended without one. */
export function answerOf(entry: HistoryEntry): HttpResponse | null {
    return entry.outcome.response ?? null;
}
