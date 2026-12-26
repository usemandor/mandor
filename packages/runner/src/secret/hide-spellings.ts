import { REDACTED } from '@mandor/vars';

import type { Reach } from './spelling-index.js';

/** A stretch of a text some spelling covers: where it starts and where it ends. */
type Stretch = [number, number];

/** Whether the text holds a spelling anywhere, read without a copy. */
export function spellsText({ few, longest }: Reach, text: string): boolean {
    if (few !== undefined) {
        return few.some((spelling) => text.includes(spelling));
    }

    for (let at = 0; at < text.length; at += 1) {
        if (longest(text, at) !== -1) {
            return true;
        }
    }

    return false;
}

/**
 * Puts the marker over every stretch of the text a spelling covers. Two that overlap are one, so
 * no end of either is left showing; two that only touch keep a marker each.
 */
export function hideSpellings(reach: Reach, text: string): string {
    if (!spellsText(reach, text)) {
        return text;
    }

    const stretches = stretchesOf(reach, text);
    let hidden = '';
    let copied = 0;

    for (const [from, to] of stretches) {
        hidden += text.slice(copied, from) + REDACTED;
        copied = to;
    }

    return hidden + text.slice(copied);
}

function stretchesOf({ longest }: Reach, text: string): Stretch[] {
    const stretches: Stretch[] = [];

    for (let at = 0; at < text.length; at += 1) {
        const end = longest(text, at);

        if (end !== -1) {
            cover(stretches, [at, end]);
        }
    }

    return stretches;
}

/** Takes one more stretch in, joined to the last when they overlap. */
function cover(stretches: Stretch[], [from, to]: Stretch): void {
    const last = stretches.at(-1);

    if (last === undefined || from >= last[1]) {
        stretches.push([from, to]);

        return;
    }

    last[1] = Math.max(last[1], to);
}
