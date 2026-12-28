import { asRecord, recordAt, degradation } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { errorsOf } from '../support/strictly-valid.js';
import { throughImport } from '../support/workspace-round-trip.js';

/** A path parameter of a document; `name` alone comes with an example. */
function parameterOf(name: string) {
    const example = name === 'name' ? { example: 'logo' } : {};

    return { name, in: 'path', required: true, schema: { type: 'string' }, ...example };
}

function operationOf(...names: string[]) {
    const responses = { '200': { description: 'OK' } };

    return { get: { parameters: names.map(parameterOf), responses } };
}

const DOCUMENT = {
    openapi: '3.1.0',
    info: { title: 'Files', version: '1' },
    paths: {
        '/users/{id}': operationOf('id'),
        '/files/{name}.{ext}': operationOf('name', 'ext'),
        '/logos/file-{name}-{ext}': operationOf('name', 'ext'),
    },
};

describe('a path of OpenAPI through an import and an export', () => {
    it('comes in as :name where the segment opens with one, and as a variable inside one', async () => {
        const { requests } = await throughImport(DOCUMENT);
        const fields = requests.map((request) => request.fields);

        expect(fields.map((each) => each['url'])).toEqual([
            '{{baseUrl}}/users/:id',
            '{{baseUrl}}/files/:name.:ext',
            '{{baseUrl}}/logos/file-{{name}}-{{ext}}',
        ]);
        expect(fields.map((each) => each['pathParams'])).toEqual([
            [expect.objectContaining({ key: 'id' })],
            [expect.objectContaining({ key: 'name' }), expect.objectContaining({ key: 'ext' })],
            undefined,
        ]);
    });

    it('says of each name inside a segment that it came in as a variable, with its value', async () => {
        const { requests } = await throughImport(DOCUMENT);

        expect(requests.map((request) => request.degradations)).toEqual([
            [],
            [],
            [
                degradation('pathPartAsVariableValued', {
                    braced: '{name}',
                    value: 'logo',
                    variable: '{{name}}',
                }),
                degradation('pathPartAsVariable', { braced: '{ext}', variable: '{{ext}}' }),
            ],
        ]);
    });

    it('leaves as the paths it came with, each name declared', async () => {
        const { again } = await throughImport(DOCUMENT);
        const paths = recordAt(again, 'paths');

        expect(Object.keys(paths)).toEqual([
            '/users/{id}',
            '/files/{name}.{ext}',
            '/logos/file-{name}-{ext}',
        ]);
        expect(
            Object.values(paths).map((path) => recordAt(asRecord(path), 'get')['parameters']),
        ).toEqual([
            [expect.objectContaining({ name: 'id', in: 'path' })],
            [
                expect.objectContaining({ name: 'name', in: 'path' }),
                expect.objectContaining({ name: 'ext', in: 'path' }),
            ],
            [
                expect.objectContaining({ name: 'name', in: 'path' }),
                expect.objectContaining({ name: 'ext', in: 'path' }),
            ],
        ]);
        await expect(errorsOf(again)).resolves.toEqual([]);
    });
});
