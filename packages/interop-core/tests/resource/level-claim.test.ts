import { describe, expect, it } from 'vitest';

import { claimTaking, followedClaim, followsSomePart } from '../../src/resource/claim-parts.js';
import { partsApart } from '../../src/resource/level-claim.js';

describe('the claim of a level, told in its settings and its responses', () => {
    it('is apart in each part that says something else, a part it lacks too', () => {
        expect(partsApart('s.r', 's.r')).toEqual([]);
        expect(partsApart('s.r', 's')).toEqual(['responses']);
        expect(partsApart('s', 't.r')).toEqual(['settings', 'responses']);
    });

    it('follows a document that changes a part nobody edited', () => {
        // Claimed, held, brought: the settings were edited.
        expect(followsSomePart('s.r', 'mine.r', 's.new')).toBe(true);
        expect(followsSomePart('s.r', 'mine.r', 'new.r')).toBe(false);
        expect(followsSomePart('s.r', 'mine.r', 's.r')).toBe(false);
        expect(followsSomePart('s', 'mine', 'new')).toBe(false);
    });

    it('takes the named parts from another claim', () => {
        expect(claimTaking('s.r', 't.u', ['responses'])).toBe('s.u');
        expect(claimTaking('s.r', '', ['responses'])).toBe('s');
        expect(claimTaking('s', 't.u', ['settings', 'responses'])).toBe('t.u');
    });

    it('moves with a rewrite in each part nobody had edited', () => {
        expect(followedClaim('s.r', 's.r', 's.after')).toBe('s.after');
        expect(followedClaim('s.r', 'mine.r', 'mine.after')).toBe('s.after');
        expect(followedClaim('s', 'mine', 'after')).toBe('s');
    });
});
