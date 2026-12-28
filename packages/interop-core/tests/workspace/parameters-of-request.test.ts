import { type CollectionItem, parseRequestItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { parametersOf } from '../../src/workspace/parameters-of-request.js';

function requestItem(body: Record<string, unknown> = {}): CollectionItem {
    return {
        kind: 'request',
        name: 'listaMascotas',
        tags: [],
        body: {
            method: 'GET',
            url: '{{baseUrl}}/pets',
            query: [],
            headers: [],
            pathParams: [],
            body: { type: 'none' },
            examples: [],
            settings: {
                timeoutMs: 30_000,
                followRedirects: true,
                maxRedirects: 5,
                validateTls: true,
            },
            ...body,
        },
    };
}

describe('the rows of a request as the parameters the document names', () => {
    it('carries the rows, the cookie split apart and the empty rows left out', () => {
        const parameters = parametersOf(
            parseRequestItem(
                requestItem({
                    method: 'POST',
                    url: '{{baseUrl}}/pets/{petId}?ver=1',
                    pathParams: [{ key: 'petId', value: '{{petId}}', enabled: true }],
                    query: [
                        {
                            key: 'limit',
                            value: '10',
                            enabled: true,
                            required: true,
                            schema: '{"type":"integer"}',
                        },
                        { key: 'off', value: '0', enabled: false },
                        { key: '', value: 'x', enabled: true },
                    ],
                    headers: [
                        { key: 'Cookie', value: 'a=1; b=2', enabled: true },
                        { key: 'X-Otro', value: 'v', enabled: true },
                    ],
                }),
            ),
        );

        expect(parameters).toEqual([
            { name: 'petId', in: 'path', required: true, value: '{{petId}}' },
            { name: 'ver', in: 'query', required: true, value: '1' },
            {
                name: 'limit',
                in: 'query',
                required: true,
                value: '10',
                schema: '{"type":"integer"}',
            },
            { name: 'off', in: 'query', required: false, value: '0', enabled: false },
            { name: 'X-Otro', in: 'header', required: false, value: 'v' },
            { name: 'a', in: 'cookie', required: false, value: '1' },
            { name: 'b', in: 'cookie', required: false, value: '2' },
        ]);
    });

    it('takes the query written in the url as required rows, before the others', () => {
        const parameters = parametersOf(
            parseRequestItem(
                requestItem({
                    url: '{{baseUrl}}/pets?fija=1&a%20b=x+y&sola#parte?no=1',
                    query: [{ key: 'b', value: '2', enabled: true }],
                }),
            ),
        );

        expect(parameters).toEqual([
            { name: 'fija', in: 'query', required: true, value: '1' },
            { name: 'a b', in: 'query', required: true, value: 'x+y' },
            { name: 'sola', in: 'query', required: true, value: '' },
            { name: 'b', in: 'query', required: false, value: '2' },
        ]);
    });

    it('drops a row schema that no JSON parses', () => {
        const parameters = parametersOf(
            parseRequestItem(
                requestItem({
                    query: [{ key: 'limit', value: '10', enabled: true, schema: '{no}' }],
                }),
            ),
        );

        expect(parameters).toEqual([{ name: 'limit', in: 'query', required: false, value: '10' }]);
    });

    it('carries what a row says it is for, and nothing of a row that says nothing', () => {
        const parameters = parametersOf(
            parseRequestItem(
                requestItem({
                    query: [
                        { key: 'limit', value: '10', enabled: true, description: 'Cuántas' },
                        { key: 'page', value: '1', enabled: true, description: '' },
                    ],
                }),
            ),
        );

        expect(parameters).toEqual([
            { name: 'limit', in: 'query', required: false, value: '10', description: 'Cuántas' },
            { name: 'page', in: 'query', required: false, value: '1' },
        ]);
    });

    /** A row with only type details promises them; a schema written on the row says it instead. */
    it('writes the schema the type details of a row promise, unless the row has one written', () => {
        const meta = { type: 'integer', required: true };
        const parameters = parametersOf(
            parseRequestItem(
                requestItem({
                    query: [
                        { key: 'page', value: '1', enabled: true, meta },
                        {
                            key: 'size',
                            value: '9',
                            enabled: true,
                            meta,
                            schema: '{"type":"string"}',
                        },
                    ],
                }),
            ),
        );

        expect(parameters.map(({ required, schema }) => [required, schema])).toEqual([
            [true, '{"type":"integer"}'],
            [true, '{"type":"string"}'],
        ]);
    });

    it('declares a variable of the path as a parameter, once, unless a path row names it', () => {
        const parameters = parametersOf(
            parseRequestItem(
                requestItem({ pathParams: [{ key: 'petId', value: '7', enabled: true }] }),
            ),
            ['petId', 'kind'],
        );

        expect(parameters).toEqual([
            { name: 'petId', in: 'path', required: true, value: '7' },
            {
                name: 'kind',
                in: 'path',
                required: true,
                value: '{{kind}}',
                schema: '{"type":"string"}',
            },
        ]);
    });
});
