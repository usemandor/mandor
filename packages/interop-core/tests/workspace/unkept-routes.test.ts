import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { RoutesRule } from '../../src/workspace/unkept-parts.js';
import { leftOutRoutes } from '../../src/workspace/unkept-routes.js';
import type { WorkspaceFolderNode } from '../../src/workspace/workspace-data.js';

const RULE: RoutesRule = { loss: 'routeNotWritten', methods: ['get', 'post'] };

function request(name: string, method: string, url: string): CollectionItem {
    return { kind: 'request', name, tags: [], body: { method, url } };
}

function level(parts: Partial<WorkspaceFolderNode>): WorkspaceFolderNode {
    return {
        name: 'Tienda',
        settings: { variables: [], headers: [] },
        folders: [],
        items: [],
        ...parts,
    };
}

describe('the requests a document with one operation for each route leaves out', () => {
    it('leaves nothing out for a format that has no such rule', () => {
        const collection = level({
            items: [request('a', 'GET', '/x'), request('b', 'GET', '/x')],
        });

        expect(leftOutRoutes(undefined, [collection])).toEqual(new Map());
    });

    it('leaves out a request that repeats the method and address of the one before', () => {
        const collection = level({
            items: [
                request('a', 'GET', '{{base}}/x'),
                request('b', 'get', 'https://api.test/x?q=1'),
            ],
        });

        expect([...leftOutRoutes(RULE, [collection])]).toEqual([
            ['collection/0/item/1', 'routeNotWritten'],
        ]);
    });

    it('keeps both when the method or the address differs', () => {
        const collection = level({
            items: [
                request('a', 'GET', '/x'),
                request('b', 'POST', '/x'),
                request('c', 'GET', '/y'),
            ],
        });

        expect(leftOutRoutes(RULE, [collection]).size).toBe(0);
    });

    it('leaves out a request with a method the document has no operation for, and takes no place for it', () => {
        const collection = level({
            items: [request('a', 'PROPFIND', '/x'), request('b', 'GET', '/x')],
        });

        expect([...leftOutRoutes(RULE, [collection])]).toEqual([
            ['collection/0/item/0', 'routeNotWritten'],
        ]);
    });

    it('writes the requests of the folders before the ones at the top, as the document does', () => {
        const collection = level({
            items: [request('top', 'GET', '/x')],
            folders: [
                level({
                    name: 'Uno',
                    items: [request('dentro', 'GET', '/x')],
                    folders: [level({ name: 'Dos', items: [request('hondo', 'GET', '/y')] })],
                }),
            ],
        });

        expect([...leftOutRoutes(RULE, [collection])]).toEqual([
            ['collection/0/item/0', 'routeNotWritten'],
        ]);
    });

    it('does not count a message, which no route carries', () => {
        const collection = level({
            items: [
                { kind: 'message', name: 'm', tags: [], body: { channel: 'a', payload: '' } },
                request('a', 'GET', '/x'),
            ],
        });

        expect(leftOutRoutes(RULE, [collection]).size).toBe(0);
    });

    it('holds a route taken by an earlier collection, as the one document does', () => {
        const first = level({ items: [request('a', 'GET', '/x')] });
        const second = level({ name: 'Otra', items: [request('b', 'GET', '/x')] });

        expect([...leftOutRoutes(RULE, [first, second])]).toEqual([
            ['collection/1/item/0', 'routeNotWritten'],
        ]);
    });
});
