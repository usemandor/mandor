import { describe, expect, it } from 'vitest';

import { recordAt } from '../../../src/openapi/document/node-access.js';
import { errorsOf } from '../support/strictly-valid.js';
import {
    requestItem,
    throughImport,
    workspaceOf,
    writtenDocument,
} from '../support/workspace-round-trip.js';

const ARRAY = '{"type":"array","items":{"type":"string"}}';

function row(key: string, value: string, extra: Record<string, unknown> = {}) {
    return { key, value, enabled: true, ...extra };
}

function parametersIn(document: Record<string, unknown>): unknown {
    return recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'post')['parameters'];
}

function writtenWith(query: Record<string, unknown>[], headers: Record<string, unknown>[] = []) {
    return writtenDocument(workspaceOf([requestItem('One', { query, headers })]));
}

describe('a list in the query written to OpenAPI', () => {
    it('is not exploded when one row holds it with commas, as the app sends it', async () => {
        const document = writtenWith([row('kind', 'a,b', { schema: ARRAY })]);

        expect(parametersIn(document)).toEqual([
            {
                name: 'kind',
                in: 'query',
                style: 'form',
                explode: false,
                schema: { type: 'array', items: { type: 'string' } },
                example: ['a', 'b'],
            },
        ]);
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it.each([
        ['with a schema each', { schema: '{"type":"integer"}' }, { type: 'integer' }, [1, 2]],
        ['with an array schema', { schema: ARRAY }, { type: 'string' }, ['1', '2']],
        ['with none', {}, {}, ['1', '2']],
    ])('is exploded when a row each holds it, %s', async (_name, extra, items, example) => {
        const document = writtenWith([row('id', '1', extra), row('id', '2', extra)]);

        expect(parametersIn(document)).toEqual([
            {
                name: 'id',
                in: 'query',
                style: 'form',
                explode: true,
                schema: { type: 'array', items },
                example,
            },
        ]);
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it('counts the rows that are sent, not the ones switched off', () => {
        const document = writtenWith([
            row('id', '1', { schema: ARRAY }),
            row('id', '2', { enabled: false }),
        ]);

        expect(parametersIn(document)).toEqual([
            expect.objectContaining({ name: 'id', explode: false, example: ['1'] }),
        ]);
    });

    it('is one header parameter for a header written twice, in any case', async () => {
        const document = writtenWith([], [row('X-Tag', 'a'), row('x-tag', 'b')]);

        expect(parametersIn(document)).toEqual([
            {
                name: 'X-Tag',
                in: 'header',
                schema: { type: 'array', items: {} },
                example: ['a', 'b'],
            },
        ]);
        await expect(errorsOf(document)).resolves.toEqual([]);
    });

    it.each([
        ['not exploded', [row('kind', 'a,b', { schema: ARRAY })]],
        ['a row each', [row('id', '1'), row('id', '2')]],
        ['a row of an exploded list', [row('kind', 'a', { schema: ARRAY, explode: true })]],
    ])('comes back the same, %s', async (_name, query) => {
        const first = writtenWith(query);
        const { again } = await throughImport(first);

        expect(parametersIn(again)).toEqual(parametersIn(first));
    });

    it('imports an exploded list a document holds as a row each', async () => {
        const { requests, again } = await throughImport({
            openapi: '3.1.0',
            info: { title: 't', version: '1' },
            paths: {
                '/pets': {
                    post: {
                        parameters: [
                            {
                                name: 'tag',
                                in: 'query',
                                schema: { type: 'array', items: { type: 'string' } },
                                example: ['a', 'b'],
                            },
                        ],
                        responses: { '200': { description: 'OK' } },
                    },
                },
            },
        });

        expect(requests[0]?.fields['query']).toEqual([
            expect.objectContaining({ key: 'tag', value: 'a', explode: true }),
            expect.objectContaining({ key: 'tag', value: 'b', explode: true }),
        ]);
        expect(parametersIn(again)).toMatchObject([{ explode: true, example: ['a', 'b'] }]);
    });
});
