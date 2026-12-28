import { describe, expect, it } from 'vitest';

import { docThing } from '../../src/lib/doc-thing.js';

describe('how a deleted line of the docs is asked for back', () => {
    it('asks for a doc by its file and for a folder by its own name', () => {
        const doc = {
            kind: 'doc',
            path: 'api/guide.md',
            name: 'guide.md',
            title: 'Guide',
        } as const;
        const folder = {
            kind: 'folder',
            path: 'api/v2',
            title: 'Versión 2',
            children: [],
        } as const;

        expect(docThing('shop', doc)).toEqual({
            area: 'doc',
            workspaceId: 'shop',
            name: 'guide.md',
        });
        expect(docThing('shop', { ...folder, children: [] })).toMatchObject({ name: 'v2' });
    });
});
