import type { WorkspaceData, WorkspaceFolderNode } from '@mandor/interop-core';
import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { placedByName } from './support/placed-by-name.js';

const NO_SETTINGS = { variables: [], headers: [] };

function item(name: string): CollectionItem {
    return { kind: 'request', name, tags: [], body: { method: 'GET', url: `/${name}` } };
}

function level(name: string, parts: Partial<WorkspaceFolderNode> = {}): WorkspaceFolderNode {
    return { name, settings: NO_SETTINGS, folders: [], items: [], ...parts };
}

const DATA: WorkspaceData = {
    name: 'Tienda',
    connections: [],
    environments: [],
    globals: [],
    docs: [],
    collections: [
        level('Pedidos', {
            items: [item('crear')],
            folders: [level('Antiguos', { items: [item('listar')], folders: [level('2019')] })],
        }),
        level('Utilidades', { items: [item('salud')] }),
    ],
};

describe('a workspace laid out as a specification keeps it', () => {
    it('lists every level by the names that lead to it, the collections and the folders alike', () => {
        const { levels } = placedByName(DATA);

        expect(levels).toEqual([
            { name: 'Pedidos', settings: NO_SETTINGS },
            { name: 'Pedidos/Antiguos', settings: NO_SETTINGS },
            { name: 'Pedidos/Antiguos/2019', settings: NO_SETTINGS },
            { name: 'Utilidades', settings: NO_SETTINGS },
        ]);
    });

    it('lists every item with the level that holds it, whichever it is', () => {
        const { items } = placedByName(DATA);

        expect(items).toEqual([
            { ...item('crear'), at: 'Pedidos', position: 0 },
            { ...item('listar'), at: 'Pedidos/Antiguos', position: 0 },
            { ...item('salud'), at: 'Utilidades', position: 0 },
        ]);
    });

    it('lists the items by name, and says the place each has among those that share its level', () => {
        const { items } = placedByName({
            ...DATA,
            collections: [
                level('Pedidos', {
                    items: [item('zeta'), item('alfa')],
                    folders: [level('Antiguos', { items: [item('beta')] })],
                }),
            ],
        });

        expect(items).toEqual([
            { ...item('alfa'), at: 'Pedidos', position: 1 },
            { ...item('beta'), at: 'Pedidos/Antiguos', position: 0 },
            { ...item('zeta'), at: 'Pedidos', position: 0 },
        ]);
    });

    it('takes a row that says what its table implies for one that says nothing', () => {
        const row = (required: boolean) => ({ key: 'a', value: '1', enabled: true, required });
        const bare = { key: 'a', value: '1', enabled: true };
        const body = {
            query: [row(false)],
            headers: [row(true)],
            pathParams: [row(true), row(false), bare],
            other: 3,
        };
        const { items } = placedByName({
            ...DATA,
            collections: [level('Pedidos', { items: [{ ...item('crear'), body }] })],
        });

        expect(items.map(({ body }) => body)).toEqual([
            { query: [bare], headers: [row(true)], pathParams: [bare, bare, bare], other: 3 },
        ]);
    });

    it('keeps the rest of the workspace, and not what the collections already say', () => {
        const held = placedByName({
            ...DATA,
            description: 'Lo de la tienda.',
        });

        expect(held).toMatchObject({ name: 'Tienda', connections: [], globals: [], docs: [] });
        expect(held).not.toHaveProperty('description');
        expect(held).not.toHaveProperty('collections');
    });
});
