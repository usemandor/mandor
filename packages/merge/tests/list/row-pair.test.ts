import { describe, expect, it } from 'vitest';

import { namesOf, rowPair } from '../../src/list/row-pair.js';

const OURS = { key: 'Accept', value: 'a' };
const THEIRS = { key: 'Accept', value: 'b', enabled: false };

describe('the two rows that answer for one', () => {
    it('are ours and theirs, with all they carry, in a list that lets a key repeat', () => {
        const pairs = ['headers', 'query', 'params', 'fields'].map((list) =>
            rowPair(list, OURS, THEIRS, []),
        );

        expect(pairs).toEqual(pairs.map(() => [OURS, THEIRS]));
    });

    it('give the second example a name nobody uses', () => {
        const taken = namesOf([{ name: 'ok' }, { name: 'ok 2' }], [{ name: 'ok' }]);
        const one = rowPair('examples', { name: 'ok' }, { name: 'ok', body: 'x' }, taken);
        const two = rowPair('examples', { name: 'ok' }, { name: 'ok' }, taken);

        expect([one?.[1], two?.[1]]).toEqual([{ name: 'ok 3', body: 'x' }, { name: 'ok 4' }]);
    });

    it('give the second response of a collection or folder a name nobody uses', () => {
        const pair = rowPair('responses', { name: 'ok' }, { name: 'ok' }, ['ok']);

        expect(pair?.[1]).toEqual({ name: 'ok 2' });
    });

    it('are none where a name is one, or where a side took the row away', () => {
        expect(rowPair('variables', OURS, THEIRS, [])).toBeUndefined();
        expect(rowPair('pathParams', OURS, THEIRS, [])).toBeUndefined();
        expect(rowPair('headers', OURS, undefined, [])).toBeUndefined();
        expect(rowPair('headers', undefined, THEIRS, [])).toBeUndefined();
    });
});
