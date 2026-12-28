import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { collectionNode, type OutlineRules } from '../../src/workspace/collection-outline.js';
import type { WorkspaceFolderNode } from '../../src/workspace/workspace-data.js';

const SETTINGS = { variables: [], headers: [] };

const RULES: OutlineRules = {
    left: new Map(),
    unnamed: new Map(),
    unkept: { collection: {}, folder: { folders: 'foldersFlattened' } },
    unwritten: { message: 'messagesNotHttp' },
};

function item(kind: string, name: string, body: CollectionItem['body'] = {}): CollectionItem {
    return { kind, name, tags: [], body };
}

const SOURCE: WorkspaceFolderNode = {
    name: 'Tienda',
    settings: SETTINGS,
    folders: [
        {
            name: 'pedidos',
            settings: SETTINGS,
            folders: [{ name: 'viejos', settings: SETTINGS, folders: [], items: [] }],
            items: [item('request', 'crear', { method: 'POST' })],
        },
    ],
    items: [item('message', 'avisar')],
};

describe('a collection of the outline', () => {
    it('is named by its place, and so is everything under it, whatever its depth', () => {
        const node = collectionNode(SOURCE, 2, RULES);
        const [folder, message] = node.children;

        expect([node.id, node.kind, node.label]).toEqual(['collection/2', 'collection', 'Tienda']);
        expect(folder?.children.map(({ id }) => id)).toEqual([
            'collection/2/folder/0/folder/0',
            'collection/2/folder/0/item/0',
        ]);
        expect(folder?.children[1]?.mark).toBe('POST');
        expect(message?.id).toBe('collection/2/item/0');
    });

    it('says on each node what the format does with it', () => {
        const [folder, message] = collectionNode(SOURCE, 0, RULES).children;

        expect(folder?.unkept).toEqual(['foldersFlattened']);
        expect(message?.reason).toBe('messagesNotHttp');
    });

    it('says which messages the server sends, and nothing of the ones that go out', () => {
        const items = [
            item('message', 'pedidoCreado', { direction: 'incoming' }),
            item('message', 'crearPedido'),
        ];
        const node = collectionNode({ ...SOURCE, folders: [], items }, 0, RULES);

        expect(node.children.map(({ direction }) => direction)).toEqual(['incoming', undefined]);
    });
});
