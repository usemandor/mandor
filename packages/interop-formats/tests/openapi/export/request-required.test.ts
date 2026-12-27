import { describe, expect, it } from 'vitest';

import { recordAt } from '../../../src/openapi/document/node-access.js';
import { errorsOf } from '../support/strictly-valid.js';
import {
    requestItem,
    throughImport,
    workspaceOf,
    writtenDocument,
} from '../support/workspace-round-trip.js';

function bodyOf(document: Record<string, unknown>): Record<string, unknown> {
    return recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'post');
}

function documented(requestBody: Record<string, unknown>) {
    return {
        openapi: '3.1.0',
        info: { title: 't', version: '1' },
        paths: {
            '/pets': { post: { requestBody, responses: { '200': { description: 'OK' } } } },
        },
    };
}

const CONTENT = { 'application/json': { example: { a: 1 } } };

describe('whether an operation requires its body', () => {
    it.each([
        ['json', { type: 'json', content: '{}' }],
        ['urlencoded', { type: 'urlencoded', fields: [{ key: 'a', value: '1', enabled: true }] }],
        ['binary', { type: 'binary', file: 'a.bin' }],
    ])('does when the request sends a %s one', async (_name, body) => {
        const document = writtenDocument(workspaceOf([requestItem('One', { body })]));

        expect(bodyOf(document)['requestBody']).toMatchObject({ required: true });
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('keeps what a document said, required or not', async () => {
        const optional = await throughImport(documented({ content: CONTENT }));
        const asked = await throughImport(documented({ required: true, content: CONTENT }));

        expect(optional.requests[0]?.fields['bodyRequired']).toBe(false);
        expect(bodyOf(optional.again)['requestBody']).not.toHaveProperty('required');
        expect(asked.requests[0]?.fields).not.toHaveProperty('bodyRequired');
        expect(bodyOf(asked.again)['requestBody']).toMatchObject({ required: true });
    });

    it('says nothing of a request that imports no body', async () => {
        const { requests } = await throughImport({
            openapi: '3.1.0',
            info: { title: 't', version: '1' },
            paths: { '/pets': { post: { responses: { '200': { description: 'OK' } } } } },
        });

        expect(requests[0]?.fields).not.toHaveProperty('bodyRequired');
    });
});
