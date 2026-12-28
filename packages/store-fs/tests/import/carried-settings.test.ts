import { describe, expect, it } from 'vitest';

import {
    carriedBy,
    claimOf,
    holdsSettings,
    replacingPatchOf,
    editedByHand,
    settingsPatchOf,
} from '../../src/import/carried-settings.js';
import { folderEntry, ORIGIN } from './support/folder-entry.js';

const AUTH = { type: 'bearer', token: '{{t}}' } as const;
const VARIABLE = { name: 'a', value: '1', enabled: true, secret: false };
const HEADER = { key: 'X-A', value: '1', enabled: true };

describe('carriedBy', () => {
    it('reads each setting the entry brings', () => {
        const carried = carriedBy(
            folderEntry('demo/a', 'A', {
                description: 'd',
                variables: [VARIABLE],
                auth: AUTH,
                headers: [HEADER],
            }),
        );

        expect(carried).toMatchObject({
            description: 'd',
            variables: [VARIABLE],
            auth: AUTH,
            headers: [HEADER],
            scripts: {},
        });
    });

    it('takes `inherit` as no auth and a description that is no text as none', () => {
        const carried = carriedBy(
            folderEntry('demo/a', 'A', { description: 1, auth: { inherit: true } }),
        );

        expect(carried.auth).toBeUndefined();
        expect(carried.description).toBeUndefined();
    });

    it('refuses a secret variable: the file goes to git', () => {
        expect(() =>
            carriedBy(folderEntry('demo/a', 'A', { variables: [{ ...VARIABLE, secret: true }] })),
        ).toThrow();
    });
});

describe('settingsPatchOf', () => {
    it('leaves no key for an empty list, so the file says none', () => {
        expect(settingsPatchOf(carriedBy(folderEntry('demo/a', 'A')))).toEqual({
            description: undefined,
            variables: undefined,
            auth: undefined,
            headers: undefined,
            scripts: undefined,
            responses: undefined,
        });
    });
});

describe('replacingPatchOf', () => {
    const mine = { name: 'A', order: [] };

    it('puts a header of the document over the one of that name, whatever its case', () => {
        const theirs = { ...HEADER, key: 'x-a', value: '2' };
        const kept = { ...HEADER, key: 'X-Mine' };
        const fresh = { ...HEADER, key: 'X-B' };
        const carried = carriedBy(folderEntry('demo/a', 'A', { headers: [fresh, theirs] }));

        expect(replacingPatchOf({ ...mine, headers: [HEADER, kept] }, carried).headers).toEqual([
            theirs,
            kept,
            fresh,
        ]);
    });

    it('puts the answers of the document over all the person had under that code', () => {
        const answer = (name: string, status: string) => ({
            name,
            status,
            contentType: '',
            body: '',
        });
        const held = [answer('mine', '401'), answer('other', '401'), answer('kept', '404')];
        const theirs = [answer('theirs', '401'), answer('new', '500')];
        const carried = carriedBy(folderEntry('demo/a', 'A', { responses: theirs }));

        expect(replacingPatchOf({ ...mine, responses: held }, carried).responses).toEqual([
            answer('theirs', '401'),
            answer('kept', '404'),
            answer('new', '500'),
        ]);
    });

    it('keeps what only the person set', () => {
        const held = {
            description: 'mine',
            variables: [VARIABLE],
            auth: AUTH,
            headers: [HEADER],
            scripts: { onResponse: { source: 'a()' } },
            responses: [{ name: 'a', status: '401', contentType: '', body: '' }],
        };

        expect(
            replacingPatchOf({ ...mine, ...held }, carriedBy(folderEntry('demo/a', 'A'))),
        ).toEqual(held);
    });

    it('leaves no key for what neither has', () => {
        expect(replacingPatchOf(mine, carriedBy(folderEntry('demo/a', 'A')))).toEqual({});
    });
});

describe('holdsSettings', () => {
    it.each([
        ['a description', { description: 'd' }],
        ['variables', { variables: [VARIABLE] }],
        ['an auth', { auth: AUTH }],
        ['headers', { headers: [HEADER] }],
        ['responses', { responses: [{ name: 'a', status: '401', contentType: '', body: '' }] }],
    ])('says yes for %s', (_name, level) => {
        expect(holdsSettings(level)).toBe(true);
    });

    it('says no for empty lists', () => {
        expect(holdsSettings({ variables: [], headers: [], scripts: {}, responses: [] })).toBe(
            false,
        );
    });
});

describe('editedByHand', () => {
    const file = { name: 'A', order: [], description: 'd' };

    it('is false for a level that declares nothing and that nobody claimed', () => {
        expect(editedByHand({ name: 'A', order: [] }, ORIGIN, 'hash')).toBe(false);
    });

    it('is true for a claimed level a person emptied: what reads is not what was claimed', () => {
        const emptied = { name: 'A', order: [], importOrigin: { ...ORIGIN, fingerprint: 'hash' } };

        expect(editedByHand(emptied, ORIGIN, 'empty')).toBe(true);
    });

    it('is true for a level with no claim, or the claim of another source', () => {
        expect(editedByHand(file, ORIGIN, 'hash')).toBe(true);
        expect(
            editedByHand(
                { ...file, importOrigin: { kind: 'bruno', sourceId: 'x', fingerprint: 'hash' } },
                ORIGIN,
                'hash',
            ),
        ).toBe(true);
    });

    it('is false while the file still hashes as it was claimed, and true once it does not', () => {
        const claimed = { ...file, importOrigin: { ...ORIGIN, fingerprint: 'hash' } };

        expect(editedByHand(claimed, ORIGIN, 'hash')).toBe(false);
        expect(editedByHand(claimed, ORIGIN, 'other')).toBe(true);
        expect(editedByHand(claimed, undefined, 'hash')).toBe(true);
    });
});

describe('claimOf', () => {
    it('claims with the hash for an origin, and nothing without one', () => {
        expect(claimOf(ORIGIN, 'hash')).toEqual({ ...ORIGIN, fingerprint: 'hash' });
        expect(claimOf(undefined, 'hash')).toBeUndefined();
    });
});
