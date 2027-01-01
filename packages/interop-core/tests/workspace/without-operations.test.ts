import { describe, expect, it } from 'vitest';

import type { CollectionItem } from '@mandor/schema';

import type { WorkspaceData, WorkspaceFolderNode } from '../../src/workspace/workspace-data.js';
import { withoutOperations } from '../../src/workspace/without-operations.js';

function item(kind: string, name: string): CollectionItem {
    return { kind, name, tags: [], body: {} };
}

function level(
    name: string,
    items: CollectionItem[],
    folders: WorkspaceFolderNode[] = [],
): WorkspaceFolderNode {
    return { name, settings: { variables: [], headers: [] }, folders, items };
}

function workspace(collections: WorkspaceFolderNode[]): WorkspaceData {
    return {
        name: 'Pasarela',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections,
    };
}

describe('withoutOperations', () => {
    it('takes the GraphQL operations and all of gRPC out of every level and leaves the rest', () => {
        const kept = withoutOperations(
            workspace([
                level(
                    'Pedidos',
                    [
                        item('message', 'saludo'),
                        item('operation', 'contar'),
                        item('grpc-message', 'seguir'),
                    ],
                    [
                        level('Entrantes', [
                            item('operation', 'estado'),
                            item('grpc', 'saludar'),
                            item('request', 'listar'),
                        ]),
                    ],
                ),
            ]),
        );

        expect(kept.collections.map(({ items }) => items.map(({ name }) => name))).toEqual([
            ['saludo'],
        ]);
        expect(
            kept.collections.flatMap(({ folders }) =>
                folders.map(({ items }) => items.map(({ name }) => name)),
            ),
        ).toEqual([['listar']]);
    });

    it('keeps the rest of the workspace as it came', () => {
        const source = workspace([level('Pedidos', [])]);

        expect(withoutOperations(source)).toEqual(source);
    });
});
