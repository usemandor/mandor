import { describe, expect, it } from 'vitest';

import { openedClash } from '../../src/conflict/opened-clash.js';

const SIDES = {
    path: 'workspaces/w/docs/guia.md',
    base: 'one\n',
    ours: 'mine\n',
    theirs: 'theirs\n',
};

describe('the file a page is looking at (opened-clash)', () => {
    it('keeps it open while its three texts stay, and opens it again when one changes', () => {
        const first = openedClash(SIDES);

        expect(openedClash({ ...SIDES })).toBe(first);
        expect(openedClash({ ...SIDES, ours: 'other\n' })).not.toBe(first);
        expect(openedClash(SIDES)).not.toBe(first);
    });
});
