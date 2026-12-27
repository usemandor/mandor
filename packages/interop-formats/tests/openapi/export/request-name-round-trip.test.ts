import {
    importPlan,
    type ExistingResource,
    type ImportResource,
    type WorkspaceData,
    type WorkspaceFolderNode,
} from '@mandor/interop-core';
import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { openapiFormat } from '../../../src/index.js';
import { recordAt } from '../../../src/openapi/document/node-access.js';
import { documentsOf } from '../../../src/openapi/export/documents-of.js';
import { readBack } from '../../conformance/support/read-back.js';

const HOST = 'https://api.tienda.test';

function request(name: string, path: string, extra: Record<string, unknown> = {}): CollectionItem {
    return {
        kind: 'request',
        name,
        tags: [],
        body: { method: 'GET', url: `${HOST}${path}`, ...extra },
    };
}

function workspaceOf(...items: CollectionItem[]): WorkspaceData {
    return {
        name: 'Tienda',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [
            { name: 'API', settings: { variables: [], headers: [] }, folders: [], items },
        ],
    };
}

function itemsUnder(level: WorkspaceFolderNode): CollectionItem[] {
    return [...level.items, ...level.folders.flatMap(itemsUnder)];
}

/** What an import of the document of `data` saves, and the document it writes again. */
async function roundTrip(data: WorkspaceData) {
    const [first] = documentsOf(data);
    const back = await readBack(openapiFormat, 'sync', data);
    const [again] = documentsOf(back);
    const items = back.collections.flatMap(itemsUnder);

    return { first: first?.document ?? {}, again: again?.document ?? {}, items };
}

function operationAt(document: Record<string, unknown>, path: string): Record<string, unknown> {
    return recordAt(recordAt(recordAt(document, 'paths'), path), 'get');
}

function namesOf(items: readonly CollectionItem[]): string[] {
    return items.map((item) => item.name).toSorted();
}

function namesBesideIn(document: unknown): string[] {
    const said = JSON.stringify(document).matchAll(/"x-mandor-name":"([^"]*)"/gu);

    return [...said].map(([, name = '']) => name);
}

/** What the workspace holds of an item an import has just written. */
function asStored(resource: ImportResource): ExistingResource {
    const { place, route, name, origin, itemKind } = resource;

    return {
        place,
        route,
        name,
        origin,
        itemKind: itemKind ?? undefined,
        fingerprint: origin.fingerprint,
    };
}

describe('the name a person gave a request, out and back in through OpenAPI', () => {
    it('travels beside a summary that says something else', async () => {
        const said = { summary: 'Every role there is', operationId: 'listRoles' };
        const { first, again, items } = await roundTrip(
            workspaceOf(request('Roles', '/roles', said)),
        );

        expect(operationAt(first, '/roles')).toMatchObject({ ...said, 'x-mandor-name': 'Roles' });
        expect(items.map((item) => item.name)).toEqual(['Roles']);
        expect(items[0]?.body).toMatchObject(said);
        expect(items[0]?.body).not.toHaveProperty('x-mandor-name');
        expect(again).toEqual(first);
    });

    it.each([
        ['its path', '/roles', {}],
        ['its path, beside an operationId', '/roles', { operationId: 'listRoles' }],
    ])('travels for a request named by %s', async (_case, name, extra) => {
        const { again, first, items } = await roundTrip(
            workspaceOf(request(name, '/roles', extra)),
        );

        expect(items.map((item) => item.name)).toEqual([name]);
        expect(again).toEqual(first);
    });

    it.each([
        [
            'two methods of one route, called by it',
            [request('/users', '/users'), request('/users', '/users', { method: 'PATCH' })],
        ],
        [
            'two requests of one name whose summary is that name',
            [request('List', '/roles'), request('Users', '/users'), request('Users', '/accounts')],
        ],
        [
            'two of one name beside one called like the number a second one takes',
            [
                request('Users', '/a'),
                request('Users (2)', '/a', { method: 'POST' }),
                request('Users', '/b'),
            ],
        ],
    ])('comes back as it was given for %s', async (_case, given) => {
        const { first, again, items } = await roundTrip(workspaceOf(...given));

        expect(namesOf(items)).toEqual(namesOf(given));
        expect(namesOf(given)).toEqual(expect.arrayContaining(namesBesideIn(first)));
        expect(again).toEqual(first);
    });

    it('comes back for the requests of one name in two folders', async () => {
        const folders = ['Store', 'Admin'].map((name) => ({
            name,
            settings: { variables: [], headers: [] },
            folders: [],
            items: [request('/users', '/users', { method: name === 'Store' ? 'GET' : 'PUT' })],
        }));
        const data = workspaceOf();
        const [collection] = data.collections;
        const nested = { ...data, collections: [{ ...collection, folders }] } as WorkspaceData;
        const { first, again, items } = await roundTrip(nested);

        expect(namesOf(items)).toEqual(['/users', '/users']);
        expect(operationAt(first, '/users')).toMatchObject({ 'x-mandor-name': '/users' });
        expect(again).toEqual(first);
    });

    it('writes no name beside for a request whose twin does not come out', async () => {
        const twin = request('Users', '/users');
        const { first, again } = await roundTrip(workspaceOf(twin, twin));

        expect(operationAt(first, '/users')).not.toHaveProperty('x-mandor-name');
        expect(again).toEqual(first);
    });

    it('is left as it is by importing the same document again', async () => {
        const [written] = documentsOf(
            workspaceOf(
                request('/users', '/users'),
                request('/users', '/users', { method: 'PATCH' }),
            ),
        );
        const codec = await openapiFormat.load();
        const files = [{ path: 'users.json', text: JSON.stringify(written?.document) }];
        const { resources } = await codec.read(files, 'collection');
        const first = importPlan(resources, [], () => 'minted').entries.flatMap(({ resource }) =>
            resource?.place === 'item' ? [resource] : [],
        );
        const again = importPlan(first, first.map(asStored), () => 'minted').entries;
        const unchanged = { class: 'update', name: '/users', unchanged: true };

        expect(again).toEqual([
            expect.objectContaining(unchanged),
            expect.objectContaining(unchanged),
        ]);
    });

    it.each([
        ['its summary', 'List roles', { summary: 'List roles' }],
        ['the summary it would be given', 'List roles', {}],
        ['its method and path, which say themselves', 'GET /roles', {}],
    ])('is not written twice when it is %s', async (_case, name, extra) => {
        const { first, items } = await roundTrip(workspaceOf(request(name, '/roles', extra)));

        expect(operationAt(first, '/roles')).not.toHaveProperty('x-mandor-name');
        expect(items.map((item) => item.name)).toEqual([name]);
    });
});

describe('a document written by somebody else', () => {
    const answered = { responses: { '200': { description: 'OK' } } };
    const documentOf = (paths: Record<string, unknown>) =>
        JSON.stringify({ openapi: '3.1.0', info: { title: 'Roles', version: '1' }, paths });

    async function operationsRead(paths: Record<string, unknown>) {
        const codec = await openapiFormat.load();
        const { resources } = await codec.read(
            [{ path: 'roles.json', text: documentOf(paths) }],
            'collection',
        );

        return resources.flatMap((each) => (each.place === 'item' ? [each] : []));
    }

    it('names each request by its summary, and by its route when the summary is taken', async () => {
        const read = await operationsRead({
            '/roles': { get: { summary: 'List', ...answered } },
            '/users': { get: { summary: 'List', ...answered } },
        });

        expect(read.map((each) => each.name)).toEqual(['List', 'GET /users']);
    });

    it('has its x-mandor-name preferred over the summary, and not kept as a key', async () => {
        const [read] = await operationsRead({
            '/roles': { get: { summary: 'List', 'x-mandor-name': 'Roles', ...answered } },
        });

        expect(read?.name).toBe('Roles');
        expect(read?.fields).toMatchObject({ summary: 'List' });
        expect(read?.fields).not.toHaveProperty('x-mandor-name');
    });
});
