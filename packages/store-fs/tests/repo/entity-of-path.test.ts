import { describe, expect, it } from 'vitest';

import { entityOfPath } from '../../src/repo/entity-of-path.js';

const WS = 'workspaces/pagos';

describe('entityOfPath', () => {
    it.each([
        ['mandor.yaml', { area: 'repo' }],
        ['globals.yaml', { area: 'globals' }],
        [`${WS}/workspace.yaml`, { area: 'workspace', workspaceId: 'pagos' }],
        [
            `${WS}/collections/collections.yaml`,
            { area: 'collections', workspaceId: 'pagos', path: '' },
        ],
        [
            `${WS}/collections/crear.yaml`,
            { area: 'collections', workspaceId: 'pagos', path: 'crear' },
        ],
        [
            `${WS}/collections/pedidos/crear.yaml`,
            { area: 'collections', workspaceId: 'pagos', path: 'pedidos/crear' },
        ],
        [
            `${WS}/collections/pedidos/folder.yaml`,
            { area: 'collections', workspaceId: 'pagos', path: 'pedidos' },
        ],
        [
            `${WS}/collections/pagos/collection.yaml`,
            { area: 'collections', workspaceId: 'pagos', path: 'pagos' },
        ],
        [
            `${WS}/docs/Notas de la API.md`,
            { area: 'doc', workspaceId: 'pagos', name: 'Notas de la API.md' },
        ],
        [
            `${WS}/environments/local.yaml`,
            { area: 'environment', workspaceId: 'pagos', id: 'local' },
        ],
        [`${WS}/connections/chat.yaml`, { area: 'connection', workspaceId: 'pagos', id: 'chat' }],
        [
            `${WS}/graphql-schemas/orders.yaml`,
            { area: 'graphql-schema', workspaceId: 'pagos', id: 'orders' },
        ],
        [
            `${WS}/graphql-schemas/orders.graphql`,
            { area: 'graphql-schema', workspaceId: 'pagos', id: 'orders' },
        ],
        [
            `${WS}/grpc-definitions/orders.yaml`,
            { area: 'grpc-definition', workspaceId: 'pagos', id: 'orders' },
        ],
    ])('names `%s`', (path, entity) => {
        expect(entityOfPath(path)).toEqual(entity);
    });

    it.each([
        '',
        'README.md',
        '.gitignore',
        'workspaces',
        'workspaces/pagos',
        'workspaces/../x/workspace.yaml',
        'workspaces/Pagos/workspace.yaml',
        `${WS}/notes.txt`,
        `${WS}/workspace.yaml/extra`,
        `${WS}/collections`,
        `${WS}/docs/a.txt`,
        `${WS}/collections/Pedidos/crear.yaml`,
        `${WS}/collections/pedidos/crear.json`,
        `${WS}/collections/folder.yaml`,
        `${WS}/collections/collection.yaml`,
        `${WS}/environments/Local.yaml`,
        `${WS}/environments/a/b.yaml`,
        `${WS}/connections/chat.json`,
        `${WS}/graphql-schemas/orders.json`,
        `${WS}/graphql-schemas/Orders.graphql`,
        `${WS}/graphql-schemas`,
        `${WS}/graphql-schemas/a/orders.graphql`,
        `${WS}/grpc-definitions/a/orders.yaml`,

        `${WS}/bodies/x.bin`,
        `${WS}/constructor/x.yaml`,
        `${WS}/__proto__/x.yaml`,
    ])('names nothing for `%s`', (path) => {
        expect(entityOfPath(path)).toBeNull();
    });
});

describe('a file of the models, at any depth', () => {
    const model = { area: 'model', workspaceId: 'w1', name: 'Pedido' };

    it('is the model it is, told by its name', () => {
        expect(entityOfPath('workspaces/w1/models/Pedido.model.yaml')).toEqual(model);
        expect(entityOfPath('workspaces/w1/models/ventas/api/Pedido.model.yaml')).toEqual(model);
    });

    it('is of the models when it is the file of a level', () => {
        expect(entityOfPath('workspaces/w1/models/models.yaml')).toEqual({
            ...model,
            name: 'models.yaml',
        });
        expect(entityOfPath('workspaces/w1/models/ventas/folder.yaml')).toEqual({
            ...model,
            name: 'folder.yaml',
        });
    });

    it('is nothing when its place is not one of the models', () => {
        expect(entityOfPath('workspaces/w1/models')).toBeNull();
        expect(entityOfPath('workspaces/w1/models/folder.yaml')).toBeNull();
        expect(entityOfPath('workspaces/w1/models/ventas/models.yaml')).toBeNull();
        expect(entityOfPath('workspaces/w1/models/Pedido.yaml')).toBeNull();
        expect(entityOfPath('workspaces/w1/models/Con Espacios/Pedido.model.yaml')).toBeNull();
    });
});

describe('a file of the docs, at any depth', () => {
    it('is the doc it is, told by its name, and a level file of a folder is of the docs too', () => {
        const doc = { area: 'doc', workspaceId: 'w1', name: 'a.md' };

        expect(entityOfPath('workspaces/w1/docs/guias/api/a.md')).toEqual(doc);
        expect(entityOfPath('workspaces/w1/docs/docs.yaml')).toEqual({ ...doc, name: 'docs.yaml' });
        expect(entityOfPath('workspaces/w1/docs/guias/folder.yaml')).toEqual({
            ...doc,
            name: 'folder.yaml',
        });
    });

    it('is nothing when its place is not one of the docs', () => {
        expect(entityOfPath('workspaces/w1/docs')).toBeNull();
        expect(entityOfPath('workspaces/w1/docs/folder.yaml')).toBeNull();
        expect(entityOfPath('workspaces/w1/docs/guias/docs.yaml')).toBeNull();
        expect(entityOfPath('workspaces/w1/docs/Con Espacios/a.md')).toBeNull();
    });
});
