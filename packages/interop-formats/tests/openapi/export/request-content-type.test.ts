import { describe, expect, it } from 'vitest';

import { recordAt } from '../../../src/openapi/document/node-access.js';
import { errorsOf } from '../support/strictly-valid.js';
import {
    requestItem,
    throughImport,
    workspaceOf,
    writtenDocument,
} from '../support/workspace-round-trip.js';

const JSON_BODY = { type: 'json', content: '{"a":1}' };
const MERGE = 'application/merge-patch+json';

function line(key: string, value: string, enabled = true) {
    return { key, value, enabled };
}

function operationIn(document: Record<string, unknown>): Record<string, unknown> {
    return recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'post');
}

function contentTypesIn(document: Record<string, unknown>): string[] {
    return Object.keys(recordAt(recordAt(operationIn(document), 'requestBody'), 'content'));
}

function writtenWith(
    body: Record<string, unknown>,
    headers: ReturnType<typeof line>[],
    inherited: ReturnType<typeof line>[] = [],
) {
    return writtenDocument(workspaceOf([requestItem('Patch', { body, headers })], inherited));
}

describe('the content type a request sends through an OpenAPI document', () => {
    it('is the one of its header, which is no parameter, nor are Accept and Authorization', async () => {
        const document = writtenWith(JSON_BODY, [
            line('content-type', MERGE),
            line('Accept', 'application/json'),
            line('Authorization', 'Bearer x'),
            line('X-Trace', '1'),
        ]);

        expect(contentTypesIn(document)).toEqual([MERGE]);
        expect(operationIn(document)['parameters']).toEqual([
            expect.objectContaining({ name: 'X-Trace', in: 'header' }),
        ]);
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('is the inherited header when the request writes none, else its own', () => {
        const inherited = [line('Content-Type', MERGE)];

        expect(contentTypesIn(writtenWith(JSON_BODY, [], inherited))).toEqual([MERGE]);
        expect(
            contentTypesIn(
                writtenWith(JSON_BODY, [line('Content-Type', 'application/x+json')], inherited),
            ),
        ).toEqual(['application/x+json']);
    });

    it.each([
        ['a header switched off', [line('Content-Type', MERGE, false)]],
        ['a variable nobody resolved', [line('Content-Type', '{{type}}')]],
        ['an empty header', [line('Content-Type', ' ')]],
    ])('is that of the kind of its body under %s', (_name, headers) => {
        expect(contentTypesIn(writtenWith(JSON_BODY, headers))).toEqual(['application/json']);
    });

    it.each([
        ['form', 'multipart/form-data'],
        ['urlencoded', 'application/x-www-form-urlencoded'],
    ])('stays that of a %s body', (type, expected) => {
        const document = writtenWith({ type, fields: [line('a', '1')] }, [
            line('Content-Type', 'multipart/mixed; boundary=xyz'),
        ]);

        expect(contentTypesIn(document)).toEqual([expected]);
    });

    it('leaves out the boundary of one send', () => {
        const document = writtenWith({ type: 'text', content: 'a' }, [
            line('Content-Type', 'multipart/mixed; boundary=xyz; charset=utf-8'),
        ]);

        expect(contentTypesIn(document)).toEqual(['multipart/mixed; charset=utf-8']);
    });

    it.each([
        [MERGE, JSON_BODY],
        ['application/vnd.pet+xml', { type: 'xml', content: '<a/>' }],
        ['text/csv', { type: 'text', content: 'a,b' }],
    ])('comes back under %s with one header that says it', async (type, body) => {
        const first = writtenWith(body, [line('Content-Type', type)]);
        const { requests, again } = await throughImport(first);

        expect(requests[0]?.fields['headers']).toEqual([line('Content-Type', type)]);
        expect(contentTypesIn(again)).toEqual([type]);
        expect(operationIn(again)['parameters']).toBeUndefined();
    });

    it('adds no header for the type its kind already says, and drops the one a document declares', async () => {
        const { requests } = await throughImport({
            openapi: '3.1.0',
            info: { title: 't', version: '1' },
            paths: {
                '/pets': {
                    post: {
                        parameters: [
                            { name: 'Content-Type', in: 'header', schema: { type: 'string' } },
                        ],
                        requestBody: { content: { 'application/json': { example: { a: 1 } } } },
                        responses: { '200': { description: 'OK' } },
                    },
                },
            },
        });

        expect(requests[0]?.fields['headers'] ?? []).toEqual([]);
    });
});
