import { documentYamlOf, type ImportResource, type WorkspaceData } from '@mandor/interop-core';
import type { CollectionItem, Connection } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { asyncapiFormat } from '../../../src/index.js';

import { documentsOf } from '../../../src/asyncapi/export/documents-of.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';
import { readBack } from '../../conformance/support/read-back.js';

const SETTINGS = { variables: [], headers: [] };

function connection(name: string, url: string): Connection {
    return { id: url, name, transport: 'websocket', url, headers: [], environmentId: null };
}

function message(name: string, channel: string, payload: string, schema = ''): CollectionItem {
    return {
        kind: 'message',
        name,
        tags: [],
        body: { channel, payload, payloadType: 'json', ...(schema === '' ? {} : { schema }) },
    };
}

type Parts = { connections?: Connection[]; folders?: Record<string, CollectionItem[]> };

function workspaceOf(parts: Parts): WorkspaceData {
    return {
        name: 'Pasarela',
        connections: parts.connections ?? [],
        environments: [],
        globals: [],
        docs: [],
        collections: [
            {
                name: 'Tráfico',
                settings: SETTINGS,
                items: [],
                folders: Object.entries(parts.folders ?? {}).map(([name, items]) => ({
                    name,
                    settings: SETTINGS,
                    folders: [],
                    items,
                })),
            },
        ],
    };
}

/** What a workspace comes back as after leaving in a document and entering again. */
async function returned(parts: Parts): Promise<ImportResource[]> {
    const [file] = documentsOf(workspaceOf(parts));

    return importResourcesOf(await documentToInterop(documentYamlOf(file?.document ?? {})));
}

async function payloadsOf(folders: Record<string, CollectionItem[]>): Promise<unknown[]> {
    return (await returned({ folders }))
        .filter(({ place }) => place === 'item')
        .map(({ fields }) => [fields['channel'], fields['payload'], fields['schema']]);
}

describe('things of one name that leave and come back', () => {
    it('are two connections still, each with its address', async () => {
        const connections = [
            connection('api', 'wss://uno.test/'),
            connection('api', 'wss://dos.test/'),
        ];
        const back = (await returned({ connections })).filter(
            ({ place }) => place === 'connection',
        );

        expect(back.map(({ name, fields }) => [name, fields['url']])).toEqual([
            ['api', 'wss://uno.test/'],
            ['api (2)', 'wss://dos.test/'],
        ]);
    });

    it('are two messages still, each with its payload and its schema', async () => {
        const folders = {
            A: [message('ping', 'a', '{\n  "de": "A"\n}', '{\n  "title": "A"\n}')],
            B: [message('ping', 'b', '{\n  "de": "B"\n}', '{\n  "title": "B"\n}')],
        };

        expect(await payloadsOf(folders)).toEqual([
            ['a', '{\n  "de": "A"\n}', '{\n  "title": "A"\n}'],
            ['b', '{\n  "de": "B"\n}', '{\n  "title": "B"\n}'],
        ]);
    });

    it('are called as they were, in one folder or in two, and the document says it again', async () => {
        const data = workspaceOf({
            folders: {
                A: [message('ping', 'a', '1'), message('ping', 'a', '2')],
                B: [message('ping', 'a', '3')],
            },
        });
        const back = await readBack(asyncapiFormat, 'async', data);
        const items = back.collections.flatMap(({ folders }) =>
            folders.flatMap((folder) => folder.items),
        );

        expect(items.map((item) => item.name)).toEqual(['ping', 'ping', 'ping']);
        expect(documentsOf(back)[0]?.document).toEqual(documentsOf(data)[0]?.document);
    });

    it('keep the payload each one edited, though they promise the same schema', async () => {
        const shared = '{\n  "title": "Evento"\n}';
        const folders = {
            A: [
                message('evento', 'a', '{\n  "n": 1\n}', shared),
                message('evento', 'b', '{\n  "n": 2\n}', shared),
            ],
        };

        expect(await payloadsOf(folders)).toEqual([
            ['a', '{\n  "n": 1\n}', shared],
            ['b', '{\n  "n": 2\n}', shared],
        ]);
    });
});

describe('a payload that leaves and comes back', () => {
    it.each([
        ['with a variable in it', '{ "id": {{id}}, "nota": "{{nota}}" }'],
        ['with a number of 64 bits', '{"id":9223372036854775807}'],
        ['with the zeros of a price', '{"precio": 10.00}'],
        ['with a key every object has', '{"__proto__":{"admin":true}}'],
        ['that is a string', '"hola"'],
        ['of several lines', '{\n  "a": [\n    1\n  ]\n}'],
    ])('is the same %s', async (_, payload) => {
        expect(await payloadsOf({ A: [message('ping', 'a', payload)] })).toEqual([
            ['a', payload, undefined],
        ]);
    });
});

describe('a message called as something every object has', () => {
    it('comes back like any other', async () => {
        const folders = { A: [message('__proto__', '__proto__', '{\n  "n": 1\n}')] };

        expect(await payloadsOf(folders)).toEqual([['__proto__', '{\n  "n": 1\n}', undefined]]);
    });
});
