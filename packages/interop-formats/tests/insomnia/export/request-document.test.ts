import { describe, expect, it } from 'vitest';

import { insomniaIdOf } from '../../../src/insomnia/export/insomnia-id.js';
import { requestDocumentOf } from '../../../src/insomnia/export/request-document.js';
import { requestOf } from '../support/sample-workspace.js';

describe('requestDocumentOf', () => {
    it('writes a request with its url, name, method and an id drawn from where it sits', () => {
        const document = requestDocumentOf(requestOf('listaMascotas'), ['Tienda'], undefined);

        expect(document).toEqual({
            url: '{{ _.baseUrl }}/pets',
            name: 'listaMascotas',
            meta: { id: insomniaIdOf('req', 'Tienda', 'listaMascotas') },
            method: 'GET',
        });
    });

    it('writes the description, the rows and the body it has', () => {
        const document = requestDocumentOf(
            requestOf('alta', {
                method: 'POST',
                description: 'Alta de una mascota',
                query: [
                    { key: 'page', value: '1', enabled: true },
                    { key: 'debug', value: '1', enabled: false },
                    { key: '', value: 'x', enabled: true },
                ],
                headers: [{ key: 'X-Key', value: '{{key}}', enabled: true }],
                body: { type: 'json', content: '{"name":"{{petName}}"}' },
            }),
            ['Tienda', 'Mascotas'],
            undefined,
        );

        expect(document).toMatchObject({
            meta: { description: 'Alta de una mascota' },
            method: 'POST',
            parameters: [
                { name: 'page', value: '1' },
                { name: 'debug', value: '1', disabled: true },
            ],
            headers: [{ name: 'X-Key', value: '{{ _.key }}' }],
            body: { mimeType: 'application/json', text: '{"name":"{{ _.petName }}"}' },
        });
        expect(document['meta']).toMatchObject({
            id: insomniaIdOf('req', 'Tienda', 'Mascotas', 'alta'),
        });
        expect(document).not.toHaveProperty('pathParameters');
        expect(document).not.toHaveProperty('authentication');
    });

    it('writes a path parameter as :name in the url and keeps its value beside it', () => {
        const document = requestDocumentOf(
            requestOf('uno', {
                url: '{{baseUrl}}/pets/:id/photos/:photo-id?x={y}',
                pathParams: [
                    { key: 'id', value: '7', enabled: true },
                    { key: 'photo-id', value: '2', enabled: true },
                    { key: '', value: 'x', enabled: true },
                ],
            }),
            ['Tienda'],
            undefined,
        );

        expect(document['url']).toBe('{{ _.baseUrl }}/pets/:id/photos/:photo-id?x={y}');
        expect(document['pathParameters']).toEqual([
            { name: 'id', value: '7' },
            { name: 'photo-id', value: '2' },
        ]);
    });

    /** Insomnia encodes a path value whole: the escapes Mandor keeps are read for it. */
    it('writes a path value decoded', () => {
        const document = requestDocumentOf(
            requestOf('uno', {
                url: '{{baseUrl}}/pets/:id',
                pathParams: [{ key: 'id', value: 'grupo%2Fapi %ZZ {{x}}', enabled: true }],
            }),
            ['Tienda'],
            undefined,
        );

        expect(document['pathParameters']).toEqual([
            { name: 'id', value: 'grupo/api %ZZ {{ _.x }}' },
        ]);
    });

    it('writes its own auth, and the one it is given when it has none of its own', () => {
        const own = requestDocumentOf(
            requestOf('uno', { auth: { type: 'bearer', token: '{{t}}' } }),
            ['Tienda'],
            { type: 'none' },
        );
        const inherited = requestDocumentOf(requestOf('uno'), ['Tienda'], {
            type: 'basic',
            username: 'ana',
            password: '{{pw}}',
        });
        const deferred = requestDocumentOf(
            requestOf('uno', { auth: { inherit: true } }),
            ['Tienda'],
            {
                type: 'none',
            },
        );

        expect(own['authentication']).toEqual({ type: 'bearer', token: '{{ _.t }}' });
        expect(inherited['authentication']).toEqual({
            type: 'basic',
            username: 'ana',
            password: '{{ _.pw }}',
        });
        expect(deferred['authentication']).toEqual({ type: 'none' });
    });

    it('writes an auth of none that the request chose itself, which stops the inheritance', () => {
        const document = requestDocumentOf(
            requestOf('uno', { auth: { type: 'none' } }),
            ['Tienda'],
            { type: 'bearer', token: '{{t}}' },
        );

        expect(document['authentication']).toEqual({ type: 'none' });
    });

    it('writes no auth for a request that inherits where nothing is above it', () => {
        const document = requestDocumentOf(
            requestOf('uno', { auth: { inherit: true } }),
            ['T'],
            undefined,
        );

        expect(document).not.toHaveProperty('authentication');
    });

    it('writes its switches and its own scripts, whose text leaves untouched', () => {
        const document = requestDocumentOf(
            {
                kind: 'request',
                name: 'Pide',
                tags: [],
                body: {
                    method: 'GET',
                    url: 'https://x',
                    settings: { followRedirects: false },
                    scripts: { onResponse: { source: 'a("{{b}}");' } },
                },
            },
            ['Tienda'],
            undefined,
        );

        expect(document['settings']).toMatchObject({ followRedirects: 'off' });
        expect(document['scripts']).toEqual({ afterResponse: 'a("{{b}}");' });
    });
});

describe('requestDocumentOf: what a row says of itself', () => {
    it('writes the description of each parameter and each header, and none for a blank one', () => {
        const document = requestDocumentOf(
            requestOf('alta', {
                query: [{ key: 'page', value: '1', enabled: true, description: 'Cuál' }],
                headers: [
                    { key: 'X-Key', value: '1', enabled: true, description: 'Quién' },
                    { key: 'X-Off', value: '2', enabled: false, description: '' },
                ],
            }),
            ['Tienda'],
            undefined,
        );

        expect(document['parameters']).toEqual([{ name: 'page', value: '1', description: 'Cuál' }]);
        expect(document['headers']).toEqual([
            { name: 'X-Key', value: '1', description: 'Quién' },
            { name: 'X-Off', value: '2', disabled: true },
        ]);
    });

    it('writes the `+` of a query row as the space it means, which Insomnia cannot send', () => {
        const document = requestDocumentOf(
            requestOf('buscar', { query: [{ key: 'a+b', value: 'c+{{d}}%2B', enabled: true }] }),
            ['Tienda'],
            undefined,
        );

        expect(document['parameters']).toEqual([{ name: 'a%20b', value: 'c%20{{ _.d }}%2B' }]);
    });
});
