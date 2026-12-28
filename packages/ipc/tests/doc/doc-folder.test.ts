import { describe, expect, it } from 'vitest';

import {
    docFolderCreateRequestSchema,
    docFolderDeleteRequestSchema,
    docFolderRenameRequestSchema,
} from '../../src/index.js';

describe('the requests about a folder of docs', () => {
    it('makes one at the top or inside another, under the id the window drew', () => {
        const made = { workspaceId: 'eventos', parent: '', id: 'k3m9', name: 'Guías' };

        expect(docFolderCreateRequestSchema.safeParse(made).success).toBe(true);
        expect(docFolderCreateRequestSchema.safeParse({ ...made, id: '../x' }).success).toBe(false);
    });

    /** The docs themselves are never one folder to rename or delete. */
    it('renames and deletes a folder by its path, never the top', () => {
        const top = { workspaceId: 'eventos', folder: '' };

        expect(docFolderDeleteRequestSchema.safeParse(top).success).toBe(false);
        expect(docFolderRenameRequestSchema.safeParse({ ...top, name: 'N' }).success).toBe(false);
    });
});
