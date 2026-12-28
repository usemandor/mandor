import type { CollectionItem, ResponseExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { InteropHttpOperation, InteropOperation } from '../../src/ir/interop-document.js';
import { namedByLevel, withTakenResponses } from '../../src/workspace/with-taken-responses.js';
import type { WorkspaceData, WorkspaceFolderNode } from '../../src/workspace/workspace-data.js';
import { workspaceOutline } from '../../src/workspace/workspace-outline.js';

function answer(name: string, status: string): ResponseExample {
    return { name, status, contentType: '', body: '' };
}

function request(name: string, body: Record<string, unknown> = {}): CollectionItem {
    return { kind: 'request', name, tags: [], body: { method: 'GET', url: 'u', ...body } };
}

const FOLDER: WorkspaceFolderNode = {
    name: 'Pedidos',
    settings: { variables: [], headers: [], responses: [answer('NoEsta', '404')] },
    folders: [],
    items: [
        request('lista'),
        request('lee', { examples: [answer('NoEsta', '200')], notInheritedResponses: ['401'] }),
        { kind: 'message', name: 'hola', tags: [], body: {} },
    ],
};

const WORKSPACE: WorkspaceData = {
    name: 'Tienda',
    connections: [],
    environments: [],
    globals: [],
    docs: [],
    collections: [
        {
            name: 'API',
            settings: { variables: [], headers: [], responses: [answer('SinSesion', '401')] },
            folders: [FOLDER],
            items: [],
        },
    ],
};

function examplesOf(item: CollectionItem | undefined): unknown {
    return (item?.body['examples'] as ResponseExample[] | undefined)?.map(({ name }) => name);
}

describe('a document with no responses for a level', () => {
    const [collection] = withTakenResponses(WORKSPACE).collections;
    const [list, read, message] = collection?.folders[0]?.items ?? [];

    it('gives each request the ones it takes, its own first and every name apart', () => {
        expect(examplesOf(list)).toEqual(['NoEsta', 'SinSesion']);
        expect(examplesOf(read)).toEqual(['NoEsta', 'NoEsta (2)']);
    });

    it('leaves the levels without them, and what takes none as it was', () => {
        expect(collection?.settings.responses).toBeUndefined();
        expect(collection?.folders[0]?.settings.responses).toBeUndefined();
        expect(message).toBe(FOLDER.items[2]);
    });

    it('tells what it loses of the responses a request takes', () => {
        const unkept = {
            collection: {},
            folder: {},
            request: { examples: 'examplesDropped' as const },
        };
        const lossesOf = (responsesOnRequests: boolean) =>
            JSON.stringify(
                workspaceOutline(WORKSPACE, {}, { ...unkept, responsesOnRequests }),
            ).match(/examplesDropped/g)?.length;

        expect(lossesOf(false)).toBe(1);
        expect(lossesOf(true)).toBe(2);
    });
});

describe('the operation of a request that takes responses', () => {
    it('says the name each one has on its level, the first of a status', () => {
        const responses = [answer('Own', '200'), answer('Uno (2)', '401'), answer('Dos', '401')];
        const http = { method: 'get', path: '/u', responses } as InteropHttpOperation;
        const operation = { http } as InteropOperation;
        const named = namedByLevel(operation, [answer('Uno', '401'), answer('Dos', '401')]);

        expect(named.http?.commonResponses).toEqual({ 401: 'Uno' });
        // Numbered apart from the request's own as it was read; up there it goes by its name.
        expect(named.http?.responses.map(({ name }) => name)).toEqual(['Own', 'Uno', 'Dos']);
        expect(namedByLevel(operation, [])).toBe(operation);
    });
});
