import { describe, expect, it } from 'vitest';

import { changedVariables } from '../../../src/mcp/variable-change.js';

const BEFORE = [
    { name: 'baseUrl', value: 'http://a.test', enabled: true, secret: false },
    { name: 'token', value: '', enabled: true, secret: true },
];

/** A file edited by hand can hold one name twice, one row secret and the other not. */
const TWINS = [
    { name: 'key', value: 'plain', enabled: true, secret: false },
    { name: 'key', value: '', enabled: true, secret: true },
];

describe('a change of variables by name', () => {
    it('keeps what it does not name, and adds what is new at the end', () => {
        expect(
            changedVariables(BEFORE, [
                { name: 'baseUrl', enabled: false },
                { name: 'region', value: 'eu' },
            ]),
        ).toEqual([
            { name: 'baseUrl', value: 'http://a.test', enabled: false, secret: false },
            BEFORE[1],
            { name: 'region', value: 'eu', enabled: true, secret: false },
        ]);
    });

    it.each([
        ['a name sent twice', [{ name: 'a' }, { name: 'a' }], [], 'twice'],
        ['removing what is not there', [], ['nope'], 'none to remove'],
        ['a value for a secret', [{ name: 'token', value: 'x' }], [], 'without a value'],
        ['a secret made of a value', [{ name: 'baseUrl', secret: true }], [], 'history'],
        ['a mark taken off', [{ name: 'token', secret: false }], [], 'only the person'],
    ])('refuses %s', (_what, set, remove, said) => {
        expect(() => changedVariables(BEFORE, set, remove)).toThrow(said);
    });

    it.each([
        ['a value', { name: 'key', value: 'next' }],
        ['a switch', { name: 'key', enabled: false }],
        ['the mark', { name: 'key', secret: true }],
    ])('refuses %s set by a name two rows hold', (_what, sent) => {
        expect(() => changedVariables(TWINS, [sent])).toThrow('more than one row');
    });

    it('takes every row of a name away, and leaves the twins it was not told about', () => {
        expect(changedVariables(TWINS, [], ['key'])).toEqual([]);
        expect(changedVariables(TWINS, [{ name: 'other', value: '1' }])).toHaveLength(3);
    });
});
