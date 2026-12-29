import { describe, expect, it } from 'vitest';

import {
    claimOfParts,
    claimTaking,
    followedClaim,
    idsApart,
    partsOfClaim,
    wholeClaimOf,
} from '../../src/resource/claim-parts.js';

describe('a claim told by parts', () => {
    it('writes and reads the parts it names', () => {
        const parts = new Map([
            ['all', 'w'],
            ['URL', 'u'],
        ]);

        expect(claimOfParts(parts)).toBe('all=w;URL=u');
        expect(partsOfClaim('all=w;URL=u')).toEqual(parts);
        expect(wholeClaimOf('all=w;URL=u')).toBe('w');
    });

    it('keeps the names of a claim that tells a whole and also has settings', () => {
        const parts = new Map([
            ['all', 'w'],
            ['settings', 's'],
        ]);

        expect(claimOfParts(parts)).toBe('all=w;settings=s');
    });

    it('reads a claim without names as the whole it is', () => {
        expect(wholeClaimOf('0123abcd')).toBe('0123abcd');
    });

    it('tells the parts two claims say differently, and takes them across', () => {
        expect(idsApart('all=w;URL=u;body=b', 'all=w;URL=v')).toEqual(['URL', 'body']);
        expect(claimTaking('all=w;URL=u;body=b', 'all=x;URL=v', ['URL', 'body'])).toBe(
            'all=w;URL=v',
        );
    });

    it('takes an untouched claim of the whole across to the parts written now', () => {
        expect(followedClaim('w', 'all=w;URL=u', 'all=x;URL=v')).toBe('all=x;URL=v');
        expect(followedClaim('z', 'all=w;URL=u', 'all=x;URL=v')).toBe('z');
    });
});
