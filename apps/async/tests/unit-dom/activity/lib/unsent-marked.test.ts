import { describe, expect, it } from 'vitest';

import { unsentMarked } from '../../../../src/renderer/activity/lib/unsent-marked.js';
import { faultEntryOf, messageEntryOf } from '../../support/activity-entries.js';

function send(id: string, sendId: number) {
    return messageEntryOf({ data: id, direction: 'out', sendId }, id);
}

/** The word main sends apart about a send it had already told. */
function word(sendId: number) {
    return messageEntryOf(
        { data: '', direction: 'out', sendId, unsent: true },
        `w${String(sendId)}`,
    );
}

describe('a send that never left', () => {
    it('is said on its own line, which keeps its place and its payload', () => {
        const marked = unsentMarked([send('a', 1), send('b', 2), faultEntryOf(), word(2)]);

        expect(marked.map((entry) => entry.id)).toEqual(['a', 'b', faultEntryOf().id]);
        expect(marked[1]?.detail).toMatchObject({ data: 'b', unsent: true });
        expect(marked[0]?.detail).not.toHaveProperty('unsent');
    });

    /** Numbers start again with each connection, and the old lines stay in the timeline. */
    it('is the newest one with that number', () => {
        const marked = unsentMarked([send('old', 1), send('new', 1), word(1)]);

        expect(marked[0]?.detail).not.toHaveProperty('unsent');
        expect(marked[1]?.detail).toMatchObject({ data: 'new', unsent: true });
    });

    it('is not said again on an older one once its number is spent', () => {
        const once = unsentMarked([send('old', 1), send('new', 1), word(1)]);
        const twice = unsentMarked([...once, send('later', 1), word(1)]);

        expect(twice[0]?.detail).not.toHaveProperty('unsent');
        expect(twice[2]?.detail).toMatchObject({ data: 'later', unsent: true });
    });

    it('leaves no line behind when its own is gone', () => {
        expect(unsentMarked([send('a', 1), word(9)]).map((entry) => entry.id)).toEqual(['a']);
    });

    it('costs a list without one nothing: it comes back the same', () => {
        const entries = [send('a', 1)];

        expect(unsentMarked(entries)).toBe(entries);
    });
});
