import { describe, expect, it } from 'vitest';

import {
    collectionItemMark,
    effectiveItemMark,
    itemFileMark,
    parseCollectionItem,
} from '../../src/index.js';

describe('the mark an item wears in the tree', () => {
    it('is the method of a request', () => {
        const item = parseCollectionItem({ kind: 'request', name: 'Login', method: 'POST' });

        expect(collectionItemMark(item)).toBe('POST');
    });

    /** A GraphQL request is always a POST: the mark says what it is, not how it leaves. */
    it('is GQL for a GraphQL request, whatever its file says of a method', () => {
        const item = parseCollectionItem({ kind: 'graphql', name: 'hero', method: 'GET' });

        expect(collectionItemMark(item)).toBe('GQL');
    });

    it('is nothing for a kind that wears none', () => {
        const item = parseCollectionItem({ kind: 'message', name: 'Pedido', method: 'POST' });

        expect(collectionItemMark(item)).toBeUndefined();
    });

    /** The tree draws what the body says only when it is a method; anything else is no mark. */
    it('is nothing for a request whose method is not one', () => {
        const lower = parseCollectionItem({ kind: 'request', name: 'Login', method: 'post' });
        const missing = parseCollectionItem({ kind: 'request', name: 'Login' });

        expect(collectionItemMark(lower)).toBeUndefined();
        expect(collectionItemMark(missing)).toBeUndefined();
    });
});

describe('the mark of an item by what it reads as', () => {
    it('is GQL for an old request whose body is GraphQL', () => {
        const body = { type: 'graphql', query: '{ a }' };
        const item = parseCollectionItem({ kind: 'request', name: 'hero', method: 'POST', body });

        expect(effectiveItemMark(item)).toBe('GQL');
    });
});

describe('the mark of a file read as it is', () => {
    it('is the one of the item it holds, and nothing for a file that is no item', () => {
        expect(itemFileMark({ kind: 'request', name: 'Login', method: 'POST' })).toBe('POST');
        expect(itemFileMark({ name: 'Orders', headers: [] })).toBeUndefined();
        expect(itemFileMark(null)).toBeUndefined();
    });
});
