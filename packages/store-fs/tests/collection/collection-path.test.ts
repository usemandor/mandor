import { join } from 'node:path';

import { claimRoute } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import {
    COLLECTION_DEFINITION_FILE,
    COLLECTIONS_FILE,
    FOLDER_FILE,
    collectionsFile,
    folderDir,
    folderFile,
    isLevelFile,
    itemFile,
} from '../../src/collection/collection-path.js';

const ROOT = 'repo';

/** Where a collection path lies on this system: the separator is the one of the platform. */
function under(...parts: string[]): string {
    return join(ROOT, 'workspaces', 'pagos', 'collections', ...parts);
}

describe('where the collection lives', () => {
    it('names the root file of the collection', () => {
        expect(collectionsFile(ROOT, 'pagos')).toBe(under('collections.yaml'));
    });

    it('names the directory of one folder and its file', () => {
        expect(folderDir(ROOT, 'pagos', 'pedidos')).toBe(under('pedidos'));
        expect(folderFile(ROOT, 'pagos', 'pedidos')).toBe(under('pedidos', 'folder.yaml'));
    });

    it('names the file of one item, keeping the extension out of the path', () => {
        expect(itemFile(ROOT, 'pagos', 'pedidos/crear')).toBe(under('pedidos', 'crear.yaml'));
    });

    /** An item written there would be the file of its collection, or one that is never listed. */
    it.each([COLLECTIONS_FILE, COLLECTION_DEFINITION_FILE, FOLDER_FILE])(
        'never gives an item of an import the place of %s',
        (file) => {
            const route = claimRoute(new Map(), 'pedidos', file.replace('.yaml', ''), 'request');

            expect(itemFile(ROOT, 'pagos', route)).not.toBe(under('pedidos', file));
        },
    );
});

describe('the files the tree keeps about its levels', () => {
    it.each([COLLECTIONS_FILE, COLLECTION_DEFINITION_FILE, FOLDER_FILE])(
        'tells %s from an item, wherever it lies',
        (file) => {
            expect(isLevelFile(under('pedidos', file))).toBe(true);
        },
    );

    it('takes any other file as an item', () => {
        expect(isLevelFile(under('pedidos', 'crear.yaml'))).toBe(false);
    });
});
