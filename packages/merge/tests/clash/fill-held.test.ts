import { describe, expect, it } from 'vitest';

import { filled, fillHeld } from '../../src/clash/fill-held.js';
import { Unanswered } from '../../src/clash/held-values.js';
import { mergeFile } from '../../src/file/merge-file.js';

const INPUT = {
    path: 'workspaces/w/collections/c/login.yaml',
    base: 'method: GET\n',
    ours: 'method: PUT\n',
    theirs: 'method: POST\n',
};

/** The place of the one question of the file. */
function held(): Unanswered {
    const [conflict] = mergeFile(INPUT).conflicts;

    if (conflict === undefined) {
        throw new Error('nothing to ask');
    }

    return new Unanswered(conflict);
}

/** A gap that is not there on the other side. */
function gap() {
    return filled(['method'], (picks) => (picks['method'] === undefined ? 'mine' : undefined));
}

describe('filling the gaps of a merge (fill-held)', () => {
    it('leaves out of a list and of a map what the picked side does not have', () => {
        const template = { list: [1, held()], map: { gone: held() } };
        const values = fillHeld(template, gap);

        expect(values.fill({})).toEqual({ list: [1, 'mine'], map: { gone: 'mine' } });
        expect(values.fill({ method: 'theirs' })).toEqual({ list: [1], map: {} });
    });

    it('hands back the very same value where nothing is asked', () => {
        const still = { a: [1, 2] };
        const template = { still, asked: held() };
        const values = fillHeld(template, gap).fill({ method: 'theirs' });

        expect((values as { still: unknown }).still).toBe(still);
    });
});
