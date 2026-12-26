import { createHash } from 'node:crypto';

import type { ConflictItem } from '@mandor/ipc';
import type { Decision } from '@mandor/merge';

/** A question as the merge words it, before it is stamped. */
type Question = Omit<ConflictItem, 'stamp'>;

const STAMP_LENGTH = 16;

/** What a question asks, in short: it is another stamp once any of its sides is another. */
export function questionStamp({ shape, base, ours, theirs, proposed }: Question): string {
    const asked = JSON.stringify([shape, base, ours, theirs, proposed]);

    return createHash('sha1').update(asked).digest('hex').slice(0, STAMP_LENGTH);
}

/**
 * The answers that were given over the questions as they are now. One given over a text that was
 * written again since answers nothing, so nothing of it is written.
 */
export function standingChoices(
    asked: readonly Question[],
    choices: Readonly<Record<string, Decision>>,
    seen: Readonly<Record<string, string>>,
): Record<string, Decision> {
    const stamps = new Map(asked.map((each) => [each.id, questionStamp(each)]));

    return Object.fromEntries(
        Object.entries(choices).filter(([id]) => stamps.has(id) && stamps.get(id) === seen[id]),
    );
}
