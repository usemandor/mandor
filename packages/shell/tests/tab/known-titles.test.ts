import { describe, expect, it } from 'vitest';

import { dropOriginState } from '../../src/index.js';
import { forgetTitle, titleOrKnown } from '../../src/tab/known-titles.js';

const TAB = { kind: 'item', resource: 'mandor://local/demo/item/a' };

describe('the last name of a thing that is gone (titleOrKnown)', () => {
    it('stands for the name it no longer has, and only for the same thing', () => {
        expect(titleOrKnown(TAB, '')).toBe('');
        expect(titleOrKnown(TAB, 'Payments')).toBe('Payments');
        expect(titleOrKnown(TAB, '')).toBe('Payments');
        expect(titleOrKnown({ ...TAB, kind: 'doc' }, '')).toBe('');
        expect(titleOrKnown(TAB, null)).toBeNull();
    });

    it('is let go with its last tab', () => {
        titleOrKnown(TAB, 'Payments');
        forgetTitle(TAB);

        expect(titleOrKnown(TAB, '')).toBe('');
    });

    it('is let go with the origin it was read in', () => {
        titleOrKnown(TAB, 'Payments');
        dropOriginState();

        expect(titleOrKnown(TAB, '')).toBe('');
    });
});
