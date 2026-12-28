import { describe, expect, it } from 'vitest';

import { detailLossesOf } from '../../src/workspace/unkept-details.js';
import { holdsUnsaidHeader } from '../../src/workspace/unkept-headers.js';
import { partsSchema } from '../../src/workspace/unkept-rows.js';

function held(type: string, key: string, value: string, enabled = true): boolean {
    return holdsUnsaidHeader(
        partsSchema.parse({ body: { type }, headers: [{ key, value, enabled }] }),
    );
}

describe('the headers a document has no parameter for', () => {
    it.each([
        ['none', 'Accept', 'text/html'],
        ['json', 'authorization', 'Bearer x'],
        ['none', 'Content-Type', 'application/json'],
        ['json', 'Content-Type', '{{type}}'],
        ['json', 'Content-Type', ' '],
        ['form', 'Content-Type', 'multipart/mixed'],
    ])('are lost on a %s body with %s: %s', (type, key, value) => {
        expect(held(type, key, value)).toBe(true);
    });

    it('include a Content-Type switched off', () => {
        expect(held('json', 'Content-Type', 'application/json', false)).toBe(true);
    });

    it.each([
        ['json', 'Content-Type', 'application/merge-patch+json'],
        ['urlencoded', 'Content-Type', 'application/x-www-form-urlencoded'],
        ['json', 'X-Trace', '1'],
    ])('keep on a %s body %s: %s', (type, key, value) => {
        expect(held(type, key, value)).toBe(false);
    });
});

describe('a header and the on and off of the rows', () => {
    const lost = { rowsOnOff: 'rowsOnWhenRequired' } as const;
    const enabledRow = (key: string) => ({ headers: [{ key, value: 'a/b', enabled: true }] });

    it.each(['Content-Type', 'Accept', 'authorization'])(
        'leaves the %s header to its own note',
        (key) => {
            expect(detailLossesOf(enabledRow(key), lost)).toEqual([]);
        },
    );

    it('tells it of a header written as a parameter', () => {
        expect(detailLossesOf(enabledRow('constructor'), lost)).toEqual(['rowsOnWhenRequired']);
    });
});
