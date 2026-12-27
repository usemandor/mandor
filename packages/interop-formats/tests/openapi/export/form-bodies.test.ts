import { describe, expect, it } from 'vitest';

import { recordAt } from '../../../src/openapi/document/node-access.js';
import { errorsOf } from '../support/strictly-valid.js';
import {
    requestItem,
    throughImport,
    workspaceOf,
    writtenDocument,
} from '../support/workspace-round-trip.js';

const URLENCODED = 'application/x-www-form-urlencoded';

function mediaOf(document: Record<string, unknown>, type = URLENCODED): Record<string, unknown> {
    const post = recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'post');

    return recordAt(recordAt(recordAt(post, 'requestBody'), 'content'), type);
}

function written(fields: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
    const body = { type: 'urlencoded', fields };

    return writtenDocument(workspaceOf([requestItem('One', { body, ...extra })]));
}

const GRANT = {
    key: 'grant_type',
    value: 'password',
    enabled: true,
    required: true,
    description: 'How.',
};
const REFRESH = { key: 'refresh_token', value: 'abc', enabled: false };
const AGE = { key: 'age', value: '7', enabled: true, meta: { type: 'integer' } };

describe('the body of a form written to OpenAPI', () => {
    it('takes the schema of the request, and reads each value by it', async () => {
        const schema = { type: 'object', properties: { age: { type: 'integer' } } };
        const document = written([AGE, REFRESH], { bodySchema: JSON.stringify(schema) });

        expect(mediaOf(document)).toEqual({ schema, example: { age: 7 } });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('says what its rows say when the request has no schema', async () => {
        const document = written([GRANT, REFRESH, AGE]);

        expect(mediaOf(document)).toEqual({
            schema: {
                type: 'object',
                properties: {
                    grant_type: { type: 'string', description: 'How.' },
                    refresh_token: { type: 'string' },
                    age: { type: 'integer' },
                },
                required: ['grant_type'],
            },
            example: { grant_type: 'password', age: 7 },
        });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('comes back from an import with its rows, and leaves the same again', async () => {
        const document = written([GRANT, REFRESH, AGE]);
        const { requests, again } = await throughImport(document);

        expect(requests[0]?.fields['body']).toEqual({
            type: 'urlencoded',
            fields: [
                { key: 'grant_type', value: 'password', enabled: true },
                { key: 'age', value: '7', enabled: true },
                { key: 'refresh_token', value: '', enabled: false },
            ],
        });
        expect(mediaOf(again)).toEqual(mediaOf(document));
    });

    it('says a key sent twice is a list, and imports a row for each', async () => {
        const document = written([
            { key: 'scope', value: 'a', enabled: true },
            { key: 'scope', value: 'b', enabled: true },
        ]);
        const { requests } = await throughImport(document);

        expect(mediaOf(document)).toEqual({
            schema: {
                type: 'object',
                properties: { scope: { type: 'array', items: { type: 'string' } } },
            },
            example: { scope: ['a', 'b'] },
        });
        expect(requests[0]?.fields['body']).toMatchObject({
            fields: [
                { key: 'scope', value: 'a' },
                { key: 'scope', value: 'b' },
            ],
        });
    });

    it('says a file of a multipart body is binary, so it comes back as a file', async () => {
        const body = {
            type: 'form',
            fields: [{ key: 'photo', value: 'a.png', enabled: true, kind: 'file' }],
        };
        const document = writtenDocument(workspaceOf([requestItem('One', { body })]));
        const { requests } = await throughImport(document);

        expect(mediaOf(document, 'multipart/form-data')['schema']).toMatchObject({
            properties: { photo: { type: 'string', format: 'binary' } },
        });
        expect(requests[0]?.fields['body']).toMatchObject({ fields: [{ kind: 'file' }] });
    });
});
