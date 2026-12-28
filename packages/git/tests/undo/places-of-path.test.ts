import { describe, expect, it } from 'vitest';

import { containersOf, holderOf } from '../../src/undo/places-of-path.js';

const WS = 'workspaces/w';

describe('where the order of a thing is kept', () => {
    it.each([
        [`${WS}/workspace.yaml`, 'mandor.yaml', 'w'],
        [`${WS}/collections/c/collection.yaml`, `${WS}/collections/collections.yaml`, 'c'],
        [`${WS}/collections/c/r.yaml`, `${WS}/collections/c/collection.yaml`, 'r'],
        [`${WS}/collections/c/f/r.yaml`, `${WS}/collections/c/f/folder.yaml`, 'r'],
        [`${WS}/collections/c/f/folder.yaml`, `${WS}/collections/c/collection.yaml`, 'f'],
        [`${WS}/docs/d.md`, `${WS}/docs/docs.yaml`, 'd.md'],
        [`${WS}/docs/f/d.md`, `${WS}/docs/f/folder.yaml`, 'd.md'],
        [`${WS}/docs/f/folder.yaml`, `${WS}/docs/docs.yaml`, 'f'],
    ])('keeps the order of %s', (path, file, key) => {
        expect(holderOf(path)).toMatchObject({ file, key });
    });

    it.each([
        `${WS}/environments/e.yaml`,
        `${WS}/connections/c.yaml`,
        `${WS}/collections/collections.yaml`,
        'globals.yaml',
    ])('keeps none for %s', (path) => {
        expect(holderOf(path)).toBeNull();
    });
});

describe('what a file is inside', () => {
    it('lists the workspace, the collection and the folders, outermost first', () => {
        expect(containersOf(`${WS}/collections/c/f/r.yaml`)).toEqual([
            `${WS}/workspace.yaml`,
            `${WS}/collections/c/collection.yaml`,
            `${WS}/collections/c/f/folder.yaml`,
        ]);
        expect(containersOf(`${WS}/docs/f/d.md`)).toEqual([
            `${WS}/workspace.yaml`,
            `${WS}/docs/f/folder.yaml`,
        ]);
        expect(containersOf('globals.yaml')).toEqual([]);
        expect(containersOf(`${WS}/workspace.yaml`)).toEqual([]);
    });

    it('holds only the workspace for what sits in an area with no folders of its own', () => {
        expect(containersOf(`${WS}/environments/old/e.yaml`)).toEqual([`${WS}/workspace.yaml`]);
    });
});
