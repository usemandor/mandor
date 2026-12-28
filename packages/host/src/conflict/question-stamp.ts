import { createHash } from 'node:crypto';

import type { Pick, Picks } from '@mandor/merge';

/** A thing to answer as the merge words it: its id and what it asks, as written. */
type Question = { id: string; asks: string };

const STAMP_LENGTH = 16;

/** What a question asks, in short: it is another stamp once any of its sides is another. */
export function questionStamp(asks: string): string {
    return createHash('sha1').update(asks).digest('hex').slice(0, STAMP_LENGTH);
}

/**
 * The sides picked over the questions as they are now. One picked over a text that was written
 * again since answers nothing, so nothing of it is written.
 */
export function standingPicks(
    asked: readonly Question[],
    picks: Picks,
    seen: Readonly<Record<string, string>>,
): Record<string, Pick> {
    const stamps = new Map(asked.map((each) => [each.id, questionStamp(each.asks)]));

    return Object.fromEntries(
        Object.entries(picks).filter(([id]) => stamps.has(id) && stamps.get(id) === seen[id]),
    );
}
