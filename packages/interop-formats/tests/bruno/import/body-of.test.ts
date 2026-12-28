import { degradation } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { requestBodyOf } from '../../../src/bruno/import/body-of.js';
import { bodyNode } from '../support/trees.js';

const FIELD = { name: 'a', value: '1', description: '', disabled: false };

describe('requestBodyOf: bodies that are text', () => {
    it('has no body when the request wrote none', () => {
        expect(requestBodyOf(undefined)).toEqual({ body: { type: 'none' }, degradations: [] });
    });

    it.each(['json', 'xml', 'text'])('keeps the text of a %s body', (type) => {
        expect(requestBodyOf(bodyNode(type, { text: 'x' }))).toEqual({
            body: { type, content: 'x' },
            degradations: [],
        });
    });

    it('keeps a SPARQL body as text, and says so', () => {
        expect(requestBodyOf(bodyNode('sparql', { text: 'ASK {}' }))).toEqual({
            body: { type: 'text', content: 'ASK {}' },
            degradations: [degradation('bodySparqlAsText')],
        });
    });

    it('has no body for a kind Mandor has no word for', () => {
        expect(requestBodyOf(bodyNode('protobuf'))).toEqual({
            body: { type: 'none' },
            degradations: [],
        });
    });
});

describe('requestBodyOf: bodies that are rows', () => {
    it('keeps the fields of a urlencoded body with their switch', () => {
        const rows = [FIELD, { ...FIELD, name: 'b', value: '2', disabled: true }];

        expect(requestBodyOf(bodyNode('form-urlencoded', { rows })).body).toEqual({
            type: 'urlencoded',
            fields: [
                { key: 'a', value: '1', enabled: true },
                { key: 'b', value: '2', enabled: false },
            ],
        });
    });

    it('keeps the text and file fields of a form, and asks for the file to be copied', () => {
        const rows = [
            { ...FIELD, name: 'name', value: 'ana' },
            { ...FIELD, name: 'avatar', value: '', file: 'C:\\fotos\\ana.png' },
            { ...FIELD, name: 'old', value: 'x', disabled: true },
        ];
        const result = requestBodyOf(bodyNode('multipart-form', { rows }));

        expect(result.body).toEqual({
            type: 'form',
            fields: [
                { key: 'name', value: 'ana', enabled: true, kind: 'text' },
                { key: 'avatar', value: '', enabled: true, kind: 'file' },
                { key: 'old', value: 'x', enabled: false, kind: 'text' },
            ],
        });
        expect(result.degradations).toEqual([
            degradation('fileFieldToCopy', { name: 'ana.png', key: 'avatar' }),
        ]);
    });

    it('keeps the file field nobody chose a file for', () => {
        const rows = [{ ...FIELD, name: 'avatar', value: '', file: '' }];

        expect(requestBodyOf(bodyNode('multipart-form', { rows }))).toEqual({
            body: {
                type: 'form',
                fields: [{ key: 'avatar', value: '', enabled: true, kind: 'file' }],
            },
            degradations: [],
        });
    });
});

describe('requestBodyOf: a file', () => {
    it('names the file that was there and leaves it to be chosen', () => {
        expect(requestBodyOf(bodyNode('file', { file: '/home/a/data.bin' }))).toEqual({
            body: { type: 'binary', file: '' },
            degradations: [degradation('fileToCopy', { name: 'data.bin' })],
        });
    });

    it('keeps the binary body when no file is named', () => {
        expect(requestBodyOf(bodyNode('file'))).toEqual({
            body: { type: 'binary', file: '' },
            degradations: [],
        });
    });
});

describe('requestBodyOf: GraphQL', () => {
    it('keeps the query and its variables', () => {
        const body = bodyNode('graphql', { text: '{ pets { id } }', variables: '{"first":1}' });

        expect(requestBodyOf(body)).toEqual({
            body: { type: 'graphql', query: '{ pets { id } }', variables: '{"first":1}' },
            degradations: [],
        });
    });
});
