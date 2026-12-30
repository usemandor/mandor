import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { workspaceDataInScope } from '../../src/workspace/workspace-data-in-scope.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';

const ITEM: CollectionItem = { kind: 'message', name: 'registrar', tags: [], body: {} };

const DATA: WorkspaceData = {
    name: 'Pasarela',
    auth: { type: 'bearer', token: 'abc' },
    connections: [
        {
            id: 'produccion',
            name: 'Produccion',
            transport: 'websocket',
            url: 'wss://a.example',
            headers: [],
            environmentId: null,
        },
    ],
    environments: [{ id: 'staging', name: 'Staging', variables: [] }],
    globals: [{ name: 'region', value: 'eu', enabled: true, secret: false }],
    docs: [{ name: 'notas.md', title: 'Notas', text: '# Notas', body: '# Notas' }],
    collections: [
        { name: 'Tienda', settings: { variables: [], headers: [] }, folders: [], items: [ITEM] },
    ],
};

describe('the workspace cut to what a scope covers (workspaceDataInScope)', () => {
    it('hands the workspace over whole when the scope is the workspace', () => {
        expect(workspaceDataInScope(DATA, 'workspace')).toEqual(DATA);
    });

    it('keeps only the collections when the scope is a collection', () => {
        expect(workspaceDataInScope({ ...DATA, auth: undefined }, 'collection')).toEqual({
            name: 'Tienda',
            connections: [],
            environments: [],
            globals: [],
            docs: [],
            collections: DATA.collections,
        });
    });

    it('takes along of the workspace what the format names, each kind by itself', () => {
        const none = { connections: [], docs: [], environments: [], globals: [] };
        const { connections, docs, environments } = DATA;

        expect(workspaceDataInScope(DATA, 'collection', ['connection'])).toMatchObject({
            ...none,
            connections: connections.map((each) => ({ ...each, auth: DATA.auth })),
            connectionEnvironments: environments,
        });
        expect(workspaceDataInScope(DATA, 'collection', ['environment', 'doc'])).toMatchObject({
            ...none,
            docs,
            environments,
        });
        expect(workspaceDataInScope(DATA, 'workspace', ['doc'])).toEqual(DATA);
    });

    it('gives the document the description of the one collection, when it has one', () => {
        const [tienda] = DATA.collections;
        const described = (description: string | undefined) =>
            workspaceDataInScope(
                {
                    ...DATA,
                    collections:
                        tienda === undefined
                            ? []
                            : [{ ...tienda, settings: { ...tienda.settings, description } }],
                },
                'collection',
            );

        expect(described('Todo lo de la tienda.').description).toBe('Todo lo de la tienda.');
        expect(described('')).not.toHaveProperty('description');
        expect(described(undefined)).not.toHaveProperty('description');
    });

    it('goes by the workspace when it reaches no collection, or more than one', () => {
        const [tienda] = DATA.collections;
        const several = tienda === undefined ? [] : [tienda, { ...tienda, name: 'Otra' }];

        expect(workspaceDataInScope({ ...DATA, collections: [] }, 'collection').name).toBe(
            'Pasarela',
        );
        expect(workspaceDataInScope({ ...DATA, collections: several }, 'collection').name).toBe(
            'Pasarela',
        );
        expect(
            workspaceDataInScope({ ...DATA, collections: several }, 'collection'),
        ).not.toHaveProperty('description');
    });
});
