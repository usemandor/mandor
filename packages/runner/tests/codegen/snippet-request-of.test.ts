import { describe, expect, it } from 'vitest';

import { GraphqlPayloadError } from '@mandor/graphql';
import { createRequestItem } from '@mandor/schema';

import { snippetRequestOf } from '../../src/codegen/snippet-request-of.js';
import type { ResolvedRequest } from '../../src/request/resolved-request.js';

function resolved(
    body: ResolvedRequest['body'],
    headers: [string, string][] = [],
): ResolvedRequest {
    return {
        method: 'POST',
        url: 'http://api.test/orders',
        headers,
        body,
        settings: createRequestItem({ name: 'Orders' }).settings,
    };
}

describe('the request a snippet is written from', () => {
    it('keeps the method, the url and the headers as they are', () => {
        const { request, leftOutFile } = snippetRequestOf(
            resolved({ type: 'none' }, [['X-A', '1']]),
        );

        expect(request).toEqual({
            method: 'POST',
            url: 'http://api.test/orders',
            headers: [['X-A', '1']],
            body: { type: 'none' },
        });
        expect(leftOutFile).toBeNull();
    });

    it.each([
        ['json', 'application/json'],
        ['xml', 'application/xml'],
        ['text', 'text/plain; charset=utf-8'],
    ] as const)('writes a %s body as text with the type it implies', (type, contentType) => {
        const { request } = snippetRequestOf(resolved({ type, content: 'abc' }));

        expect(request.body).toEqual({ type: 'text', contentType, text: 'abc' });
    });

    /** A send drops the comments and the trailing commas of a JSONC body; the code does too. */
    it('writes a JSON body as the JSON a send puts on the wire, on one line', () => {
        const content =
            '{\n    "email": "a@b.test",\n    "password": "x"\n    //"password": "y"\n}';
        const { request } = snippetRequestOf(resolved({ type: 'json', content }));

        expect(request.body).toEqual({
            type: 'text',
            contentType: 'application/json',
            text: '{"email":"a@b.test","password":"x"}',
        });
    });

    it('prefers the content type the user wrote, whatever the case of its name', () => {
        const { request } = snippetRequestOf(
            resolved({ type: 'json', content: '{}' }, [
                ['Content-Type', 'application/vnd.api+json'],
            ]),
        );

        expect(request.body).toEqual({
            type: 'text',
            contentType: 'application/vnd.api+json',
            text: '{}',
        });
    });

    /** The query reaches the server with the same meaning: only what it ignores is left out. */
    it('writes a GraphQL body as the payload of a send, its query on one line', () => {
        const { request } = snippetRequestOf(
            resolved({
                type: 'graphql',
                query: 'query Pets($id: ID!) {\n  pets(id: $id) {\n    id\n  }\n}\n',
                variables: '{ "id": "1" }',
            }),
        );

        expect(request.body).toEqual({
            type: 'text',
            contentType: 'application/json',
            text: JSON.stringify({
                query: 'query Pets($id:ID!){pets(id:$id){id}}',
                variables: { id: '1' },
            }),
        });
    });

    /** The send adds it when the user wrote none; a snippet that left it out would ask less. */
    it('asks what a send asks of a GraphQL body: its answer type, unless the user wrote one', () => {
        const body = { type: 'graphql', query: '{ a }', variables: '' } as const;
        const asked = snippetRequestOf(resolved(body, [['X-A', '1']])).request.headers;
        const written = snippetRequestOf(resolved(body, [['accept', 'text/plain']])).request
            .headers;

        expect(asked).toEqual([
            ['X-A', '1'],
            ['Accept', 'application/graphql-response+json, application/json;q=0.9'],
        ]);
        expect(written).toEqual([['accept', 'text/plain']]);
    });

    it('adds no Accept to a body that implies none', () => {
        const { request } = snippetRequestOf(resolved({ type: 'json', content: '{}' }));

        expect(request.headers).toEqual([]);
    });

    it('refuses a GraphQL body a send would refuse', () => {
        expect(() =>
            snippetRequestOf(
                resolved({ type: 'graphql', query: 'subscription { a }', variables: '' }),
            ),
        ).toThrow(GraphqlPayloadError);
    });

    it('writes the fields of a urlencoded body as pairs', () => {
        const { request } = snippetRequestOf(
            resolved({ type: 'urlencoded', fields: [['a', 'b c']] }),
        );

        expect(request.body).toEqual({ type: 'urlencoded', fields: [['a', 'b c']] });
    });

    it('writes the fields of a form with their name and kind', () => {
        const { request } = snippetRequestOf(
            resolved({
                type: 'form',
                fields: [
                    { key: 'name', value: 'Ana', kind: 'text' },
                    { key: 'logo', value: 'files/logo.png', kind: 'file' },
                ],
            }),
        );

        expect(request.body).toEqual({
            type: 'form',
            fields: [
                { name: 'name', value: 'Ana', kind: 'text' },
                { name: 'logo', value: 'files/logo.png', kind: 'file' },
            ],
        });
    });

    it('carries the content type a field of a form names', () => {
        const field = { key: 'data', value: '{}', kind: 'text' } as const;
        const { request } = snippetRequestOf(
            resolved({ type: 'form', fields: [{ ...field, contentType: 'application/json' }] }),
        );

        expect(request.body).toEqual({
            type: 'form',
            fields: [{ name: 'data', value: '{}', kind: 'text', contentType: 'application/json' }],
        });
    });

    it('says which auth only the send applies, and nothing when the headers carry it', () => {
        const signing = { scheme: 'digest', username: 'ada', password: 'x' } as const;

        expect(snippetRequestOf({ ...resolved({ type: 'none' }), signing }).leftOutAuth).toBe(
            'digest',
        );
        expect(snippetRequestOf(resolved({ type: 'none' })).leftOutAuth).toBeNull();
    });

    it('leaves a binary body out and says which file it was', () => {
        const { request, leftOutFile } = snippetRequestOf(
            resolved({ type: 'binary', file: 'files/logo.png' }),
        );

        expect(request.body).toEqual({ type: 'none' });
        expect(leftOutFile).toBe('files/logo.png');
    });

    it('names a file chosen on this computer by its name, with nothing of where it is', () => {
        const local = { id: 'f1' };
        const names = new Map([['f1', 'tea.png']]);
        const field = { key: 'photo', value: '', kind: 'file', local } as const;
        const form = snippetRequestOf(resolved({ type: 'form', fields: [field] }), names);
        const binary = snippetRequestOf(resolved({ type: 'binary', file: '', local }), names);

        expect(form.request.body).toEqual({
            type: 'form',
            fields: [{ name: 'photo', value: 'tea.png', kind: 'file' }],
        });
        expect(binary.leftOutFile).toBe('tea.png');
        expect(snippetRequestOf(resolved({ type: 'binary', file: '' })).leftOutFile).toBeNull();
    });
});
