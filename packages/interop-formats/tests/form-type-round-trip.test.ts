import type { InteropCodec, InteropFile, WorkspaceData } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { brunoCodec } from '../src/bruno/bruno-codec.js';
import { insomniaCodec } from '../src/insomnia/insomnia-codec.js';
import { openapiCodec } from '../src/openapi/openapi-codec.js';
import { postmanCodec } from '../src/postman/postman-codec.js';

const DATA = {
    key: 'data',
    value: '{"a":1}',
    enabled: true,
    kind: 'text',
    contentType: 'application/json',
};

const PLAIN = { key: 'plain', value: 'x', enabled: true, kind: 'text' };

const PIC = { key: 'pic', value: 'me.png', enabled: true, kind: 'file', contentType: 'image/x-me' };

function workspaceOf(fields: readonly object[]): WorkspaceData {
    const body = { method: 'POST', url: 'https://h.test/x', body: { type: 'form', fields } };

    return {
        name: 'Tienda',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [
            {
                name: 'Tienda',
                settings: { variables: [], headers: [] },
                folders: [],
                items: [{ kind: 'request', name: 'subir', tags: [], body }],
            },
        ],
    };
}

/** The fields of the form after the request went out to a file of the format and came back. */
async function fieldsAfter(codec: InteropCodec): Promise<Record<string, unknown>[]> {
    const files: InteropFile[] = codec
        .documentsOf(workspaceOf([DATA, PLAIN, PIC]))
        .map((file) => ({ path: file.path, text: codec.textOf(file.document) }));
    const read = await codec.read(files, 'workspace');
    const item = read.resources.find((resource) => resource.place === 'item');
    const body = item?.fields['body'] as { fields: Record<string, unknown>[] };

    return body.fields;
}

function typesOf(fields: Record<string, unknown>[]): [unknown, unknown][] {
    return fields.map(({ key, contentType }) => [key, contentType]);
}

describe('the content type of a field of a form through the files of another client', () => {
    it.each([
        ['Bruno', brunoCodec],
        ['OpenAPI', openapiCodec],
        ['Postman', postmanCodec],
    ])('comes back from %s on the field that named it', async (_name, codec) => {
        expect(typesOf(await fieldsAfter(codec))).toEqual([
            ['data', 'application/json'],
            ['plain', undefined],
            ['pic', 'image/x-me'],
        ]);
    });

    /** Insomnia names the type of a text alone: a file goes by what its extension says. */
    it('comes back from Insomnia on a text, and not on a file', async () => {
        expect(typesOf(await fieldsAfter(insomniaCodec))).toEqual([
            ['data', 'application/json'],
            ['plain', undefined],
            ['pic', undefined],
        ]);
    });
});
