import type { SendableBody } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { InsomniaBody } from '../../../src/insomnia/document/insomnia-tree.js';
import { bodyDocumentOf } from '../../../src/insomnia/export/body-document.js';
import { requestBodyOf } from '../../../src/insomnia/import/body-of.js';

function textOf(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

/** A body document as the import reads it: the same words, in the shape of the tree. */
function insomniaBodyOf(document: Record<string, unknown> | undefined): InsomniaBody {
    const rows = Array.isArray(document?.['params'])
        ? (document['params'] as Record<string, unknown>[])
        : [];

    return {
        mimeType: textOf(document?.['mimeType']),
        text: textOf(document?.['text']),
        fileName: textOf(document?.['fileName']),
        params: rows.map((row) => ({
            name: textOf(row['name']),
            value: textOf(row['value']),
            description: textOf(row['description']),
            disabled: row['disabled'] === true,
            type: textOf(row['type']),
            fileName: textOf(row['fileName']),
        })),
    };
}

describe('bodyDocumentOf', () => {
    it('writes no body for a request that sends none', () => {
        expect(bodyDocumentOf({ type: 'none' })).toBeUndefined();
    });

    it.each([
        ['json', 'application/json'],
        ['text', 'text/plain'],
        ['xml', 'application/xml'],
    ] as const)('writes a %s body as %s text', (type, mimeType) => {
        expect(bodyDocumentOf({ type, content: '{{a}}' })).toEqual({ mimeType, text: '{{a}}' });
    });

    it('writes the fields of a urlencoded body as rows', () => {
        expect(
            bodyDocumentOf({
                type: 'urlencoded',
                fields: [
                    { key: 'a', value: '1', enabled: true },
                    { key: 'b', value: '2', enabled: false },
                ],
            }),
        ).toEqual({
            mimeType: 'application/x-www-form-urlencoded',
            params: [
                { name: 'a', value: '1' },
                { name: 'b', value: '2', disabled: true },
            ],
        });
    });

    it('writes the text and file fields of a form, leaving out a field with no name', () => {
        expect(
            bodyDocumentOf({
                type: 'form',
                fields: [
                    { key: 'name', value: 'ana', enabled: true, kind: 'text' },
                    { key: 'avatar', value: 'ana.png', enabled: false, kind: 'file' },
                    { key: '', value: 'x', enabled: true, kind: 'text' },
                ],
            }),
        ).toEqual({
            mimeType: 'multipart/form-data',
            params: [
                { name: 'name', value: 'ana' },
                { name: 'avatar', value: '', type: 'file', fileName: 'ana.png', disabled: true },
            ],
        });
    });

    it('writes the file of a binary body', () => {
        expect(bodyDocumentOf({ type: 'binary', file: 'data.bin' })).toEqual({
            mimeType: 'application/octet-stream',
            fileName: 'data.bin',
        });
    });

    it('writes a GraphQL body as the JSON of the query, with the variables as an object', () => {
        const document = bodyDocumentOf({
            type: 'graphql',
            query: '{ pets }',
            variables: '{"first":1}',
            operationName: 'Pets',
        });

        expect(document?.['mimeType']).toBe('application/graphql');
        expect(JSON.parse(String(document?.['text']))).toEqual({
            query: '{ pets }',
            variables: { first: 1 },
            operationName: 'Pets',
        });
    });

    it('writes no variables when there are none, and keeps as text what is not JSON', () => {
        const none = bodyDocumentOf({ type: 'graphql', query: '{ a }', variables: '  ' });
        const text = bodyDocumentOf({ type: 'graphql', query: '{ a }', variables: 'not json' });

        expect(JSON.parse(String(none?.['text']))).toEqual({ query: '{ a }' });
        expect(JSON.parse(String(text?.['text']))).toEqual({
            query: '{ a }',
            variables: 'not json',
        });
    });

    it('writes what each row of a table says of itself', () => {
        const note = { description: 'Qué es' };

        expect(
            bodyDocumentOf({
                type: 'urlencoded',
                fields: [
                    { key: 'a', value: '1', enabled: true, ...note },
                    { key: 'b', value: '2', enabled: true, description: '' },
                ],
            }),
        ).toEqual({
            mimeType: 'application/x-www-form-urlencoded',
            params: [
                { name: 'a', value: '1', ...note },
                { name: 'b', value: '2' },
            ],
        });
        expect(
            bodyDocumentOf({
                type: 'form',
                fields: [
                    { key: 'n', value: 'ana', enabled: true, kind: 'text', ...note },
                    { key: 'f', value: 'a.png', enabled: true, kind: 'file', ...note },
                    { key: 'm', value: 'x', enabled: true, kind: 'text', description: '' },
                ],
            }),
        ).toEqual({
            mimeType: 'multipart/form-data',
            params: [
                { name: 'n', value: 'ana', ...note },
                { name: 'f', value: '', type: 'file', fileName: 'a.png', ...note },
                { name: 'm', value: 'x' },
            ],
        });
    });

    it.each<SendableBody>([
        { type: 'json', content: '{"a":1}' },
        { type: 'text', content: 'plain' },
        { type: 'xml', content: '<a/>' },
        {
            type: 'urlencoded',
            fields: [{ key: 'a', value: '1', enabled: false, description: 'Qué es' }],
        },
        {
            type: 'form',
            fields: [
                { key: 'n', value: 'ana', enabled: true, kind: 'text', description: 'Nombre' },
                { key: 'f', value: '', enabled: true, kind: 'file', description: 'Foto' },
            ],
        },
        { type: 'binary', file: '' },
        { type: 'graphql', query: '{ a }', variables: '{\n  "x": 1\n}', operationName: 'Op' },
        { type: 'graphql', query: '{ a }', variables: 'not json' },
        { type: 'graphql', query: '{ a }', variables: '' },
    ])('reads back as the same body, which names no file, when the import reads it: %j', (body) => {
        const read = requestBodyOf(insomniaBodyOf(bodyDocumentOf(body)));

        expect(read.body).toEqual(body);
    });
});
