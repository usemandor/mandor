import { describe, expect, it } from 'vitest';

import { isPrivateEntry, PRIVATE_PATHSPECS, PRIVATE_RULE } from '../../src/repo/private-dir.js';

describe('the names of the private directory', () => {
    /** Windows and macOS do not tell the cases apart: every one of these is the same folder. */
    it('knows the directory however its name is written', () => {
        expect(['.mandor', '.MANDOR', '.Mandor'].every(isPrivateEntry)).toBe(true);
        expect(['.mandor2', 'mandor', 'mandor.yaml', 'workspaces'].some(isPrivateEntry)).toBe(
            false,
        );
    });

    /** The name Windows also answers to for it: a path written that way lands inside. */
    it('knows it by the short name Windows gives it', () => {
        expect(['MANDOR~1', 'mandor~12'].every(isPrivateEntry)).toBe(true);
        expect(['MANDOR~1.YAM', 'mandor~x'].some(isPrivateEntry)).toBe(false);
    });

    it('asks git for it without minding the case, and ignores it by its own name', () => {
        expect(PRIVATE_PATHSPECS).toEqual([':(icase).mandor', ':(icase)mandor~*']);
        expect(PRIVATE_RULE).toBe('.mandor/');
    });
});
