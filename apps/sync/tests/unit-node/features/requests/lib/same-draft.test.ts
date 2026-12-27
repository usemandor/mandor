import { describe, expect, it } from 'vitest';

import { sameDraft } from '../../../../../src/renderer/features/requests/lib/same-draft.js';

describe('whether a draft is what the file holds', () => {
    it('reads two values alike however deep they are built', () => {
        const one = { headers: [{ key: 'a', value: '1' }], url: '/x' };
        const other = { url: '/x', headers: [{ key: 'a', value: '1' }] };

        expect(sameDraft(one, other)).toBe(true);
        expect(sameDraft(one, { ...other, headers: [{ key: 'a', value: '2' }] })).toBe(false);
    });

    /** A key that says nothing writes nothing to the file. */
    it('takes a key with no value as a key that is not there', () => {
        expect(sameDraft({ url: '/x', auth: undefined }, { url: '/x' })).toBe(true);
        expect(sameDraft({ url: '/x' }, { url: '/x', auth: undefined })).toBe(true);
        expect(sameDraft({ url: '/x', auth: null }, { url: '/x' })).toBe(false);
    });

    it('tells a list from an object, and a list from a longer one', () => {
        expect(sameDraft([], {})).toBe(false);
        expect(sameDraft([1], [1, 2])).toBe(false);
        expect(sameDraft(['a'], { 0: 'a' })).toBe(false);
        expect(sameDraft(null, {})).toBe(false);
        expect(sameDraft(1, '1')).toBe(false);
    });
});
