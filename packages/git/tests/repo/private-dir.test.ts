import { describe, expect, it } from 'vitest';

import { isPrivateEntry, PRIVATE_PATHSPEC, PRIVATE_RULE } from '../../src/repo/private-dir.js';

describe('the names of the private directory', () => {
    /** Windows and macOS do not tell the cases apart: every one of these is the same folder. */
    it('knows the directory however its name is written', () => {
        expect(['.mandor', '.MANDOR', '.Mandor'].every(isPrivateEntry)).toBe(true);
        expect(['.mandor2', 'mandor', 'mandor.yaml', 'workspaces'].some(isPrivateEntry)).toBe(
            false,
        );
    });

    it('asks git for it without minding the case, and ignores it by its own name', () => {
        expect(PRIVATE_PATHSPEC).toBe(':(icase).mandor');
        expect(PRIVATE_RULE).toBe('.mandor/');
    });
});
