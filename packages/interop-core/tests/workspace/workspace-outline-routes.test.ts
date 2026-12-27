import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { OutlineNode } from '../../src/workspace/outline-node.js';
import type { UnkeptLevels } from '../../src/workspace/unkept-parts.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';
import { workspaceOutline } from '../../src/workspace/workspace-outline.js';

const NO_SETTINGS = { variables: [], headers: [] };

function request(name: string, method: string, url: string): CollectionItem {
    return { kind: 'request', name, tags: [], body: { method, url } };
}

const RULES: UnkeptLevels = {
    collection: {},
    folder: {},
    request: { routes: { loss: 'routeNotWritten', methods: ['get', 'post'] } },
};

const DATA: WorkspaceData = {
    name: 'Tienda',
    connections: [],
    environments: [],
    globals: [],
    docs: [],
    collections: [
        {
            name: 'API',
            settings: NO_SETTINGS,
            items: [
                request('arriba', 'GET', '{{base}}/x'),
                request('otro', 'POST', '/x'),
                request('raro', 'PROPFIND', '/z'),
            ],
            folders: [
                {
                    name: 'Carpeta',
                    settings: NO_SETTINGS,
                    items: [request('dentro', 'GET', '/x'), request('repite', 'GET', '/x')],
                    folders: [],
                },
            ],
        },
        {
            name: 'Otra',
            settings: NO_SETTINGS,
            items: [request('mismo', 'GET', '/x')],
            folders: [],
        },
    ],
};

function reasonsOf(nodes: readonly OutlineNode[]): [string, string | undefined][] {
    return nodes.flatMap((node) => [
        [node.label, node.reason] as [string, string | undefined],
        ...reasonsOf(node.children),
    ]);
}

describe('the requests of a document that has one operation for each route', () => {
    it('leave out the ones that repeat a route or name a method it has none for', () => {
        expect(reasonsOf(workspaceOutline(DATA, {}, RULES))).toEqual([
            ['API', undefined],
            ['Carpeta', undefined],
            ['dentro', undefined],
            ['repite', 'routeNotWritten'],
            ['arriba', 'routeNotWritten'],
            ['otro', undefined],
            ['raro', 'routeNotWritten'],
            // One document holds every collection: the route is taken by the one before, and
            // nothing under this one is written.
            ['Otra', ''],
            ['mismo', 'routeNotWritten'],
        ]);
    });

    it('leave out nothing for a format that names no such rule', () => {
        const nodes = workspaceOutline(DATA, {}, { collection: {}, folder: {}, request: {} });

        expect(reasonsOf(nodes).filter(([, reason]) => reason !== undefined)).toEqual([]);
    });

    it('keep the reason the format has for the kind, when it has one', () => {
        const nodes = workspaceOutline(DATA, { request: 'messagesNotHttp' }, RULES);

        expect(
            reasonsOf(nodes)
                .filter(([label]) => ['dentro', 'repite', 'arriba'].includes(label))
                .map(([, reason]) => reason),
        ).toEqual(['messagesNotHttp', 'messagesNotHttp', 'messagesNotHttp']);
    });
});

describe('the requests of a document that names each operation once', () => {
    const named = (name: string, url: string): CollectionItem => ({
        kind: 'request',
        name,
        tags: [],
        body: { method: 'GET', url, operationId: 'list' },
    });
    const data: WorkspaceData = {
        ...DATA,
        collections: [
            { name: 'A', settings: NO_SETTINGS, items: [named('first', '/a')], folders: [] },
            { name: 'B', settings: NO_SETTINGS, items: [named('second', '/b')], folders: [] },
        ],
    };

    it('say which one loses the operationId another wrote before it', () => {
        const nodes = workspaceOutline(
            data,
            {},
            {
                collection: {},
                folder: {},
                request: {
                    routes: {
                        loss: 'routeNotWritten',
                        methods: ['get'],
                        unnamed: 'operationIdRepeated',
                    },
                },
            },
        );
        const unkept = nodes.flatMap((node) => node.children.map((child) => child.unkept));

        expect(unkept).toEqual([undefined, ['operationIdRepeated']]);
    });
});
