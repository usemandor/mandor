import { describe, expect, it } from 'vitest';

import { collectionsWithItems, tagPathOf } from '../../src/workspace/tag-paths.js';

const SETTINGS = { variables: [], headers: [] };
const ITEM = { kind: 'request', name: 'a', tags: [], body: {} };

function collection(name: string, items: (typeof ITEM)[], inside: (typeof ITEM)[] = []) {
    const folder = { name: 'f', settings: SETTINGS, folders: [], items: inside };

    return { name, settings: SETTINGS, folders: [folder], items };
}

describe('the tag paths of a document', () => {
    it('come from the collections that hold a request, however deep', () => {
        const all = [
            collection('top', [ITEM]),
            collection('deep', [], [ITEM]),
            collection('no', []),
        ];

        expect(collectionsWithItems(all).map(({ name }) => name)).toEqual(['top', 'deep']);
    });

    it('name one folder per part, and none for a blank one', () => {
        expect(tagPathOf('Admin / Roles')).toEqual(['Admin', 'Roles']);
        expect(tagPathOf(' /  / a/b')).toEqual(['a/b']);
    });
});
