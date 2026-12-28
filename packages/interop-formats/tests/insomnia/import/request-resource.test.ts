import { degradation, importResourceSchema } from '@mandor/interop-core';
import { requestItemSchema } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { requestResourceOf } from '../../../src/insomnia/import/request-resource.js';
import { requestNode, rowOf } from '../support/trees.js';

const SOURCE = 'workspace:w';
const ROUTE = 'tienda/lista';

function resourceOf(overrides: Parameters<typeof requestNode>[0] = {}) {
    return requestResourceOf(requestNode(overrides), SOURCE, ROUTE);
}

describe('requestResourceOf', () => {
    it('is an item of the workspace under its route, with the origin of the document', () => {
        const resource = resourceOf();

        expect(resource).toMatchObject({
            place: 'item',
            itemKind: 'request',
            route: ROUTE,
            name: 'Lista',
            origin: { kind: 'insomnia', sourceId: SOURCE },
            degradations: [],
        });
        expect(resource.origin.fingerprint).toMatch(/\S/);
        expect(importResourceSchema.safeParse(resource).success).toBe(true);
    });

    it('writes a request the schema of Mandor reads, with every part of the Insomnia one', () => {
        const resource = resourceOf({
            method: 'post',
            url: 'https://api.test/:species/pets',
            description: 'Alta',
            headers: [rowOf('Accept', 'application/json'), rowOf('X-Off', '1', { disabled: true })],
            parameters: [rowOf('page', '1')],
            pathParameters: [rowOf('species', 'dog')],
            body: { mimeType: 'application/json', text: '{}', fileName: '', params: [] },
            authentication: { type: 'bearer', token: '{{ _.token }}' },
        });

        expect(
            requestItemSchema.safeParse({ ...resource.fields, name: resource.name }).success,
        ).toBe(true);
        expect(resource.fields).toMatchObject({
            method: 'POST',
            url: 'https://api.test/:species/pets',
            description: 'Alta',
            headers: [
                { key: 'Accept', value: 'application/json', enabled: true },
                { key: 'X-Off', value: '1', enabled: false },
            ],
            query: [{ key: 'page', value: '1', enabled: true }],
            pathParams: [{ key: 'species', value: 'dog', enabled: true }],
            body: { type: 'json', content: '{}' },
            auth: { type: 'bearer', token: '{{token}}' },
        });
    });

    it('writes the references the way Mandor does, wherever the request uses one', () => {
        const resource = resourceOf({
            url: '{{ _.base }}/pets',
            headers: [rowOf('X-Key', '{{ _.key }}')],
        });

        expect(resource.fields).toMatchObject({
            url: '{{base}}/pets',
            headers: [{ key: 'X-Key', value: '{{key}}' }],
        });
        expect(resource.degradations).toEqual([]);
    });

    it('says what it could not hold, each sentence once, auth and body first', () => {
        const resource = resourceOf({
            url: '{% cookie %}/pets',
            headers: [rowOf('X-Id', '{% cookie %}')],
            body: { mimeType: 'application/vnd.api+json', text: '{}', fileName: '', params: [] },
            authentication: { type: 'ntlm' },
        });

        expect(resource.degradations).toEqual([
            degradation('authNoEquivalentRequest', { type: 'ntlm' }),
            degradation('bodyTypeAsText', { type: 'application/vnd.api+json' }),
            degradation('templateUnsupported', { template: '{% cookie %}' }),
        ]);
        expect(resource.fields['auth']).toEqual({ type: 'none' });
    });

    it('leaves out what the request did not say', () => {
        const { fields } = resourceOf();

        expect(fields).not.toHaveProperty('description');
        expect(fields).not.toHaveProperty('auth');
        expect(fields).not.toHaveProperty('headers');
    });

    it('has the same fingerprint for the same request and another for a changed one', () => {
        const first = resourceOf({ url: 'https://a.test' }).origin.fingerprint;

        expect(resourceOf({ url: 'https://a.test' }).origin.fingerprint).toBe(first);
        expect(resourceOf({ url: 'https://b.test' }).origin.fingerprint).not.toBe(first);
    });

    it('takes its switches and its scripts, whose text enters untouched', () => {
        const resource = resourceOf({
            scripts: { preRequest: 'const a = "{{ _.b }}";', afterResponse: '' },
            settings: {
                followRedirects: 'off',
                encodeUrl: false,
                rebuildPath: true,
                renderRequestBody: true,
                sendCookies: true,
                storeCookies: true,
            },
        });

        expect(resource.fields).toMatchObject({
            settings: { followRedirects: false, encodeUrl: false },
            scripts: { onBeforeRequest: { source: 'const a = "{{ _.b }}";' } },
        });
        expect(resource.degradations).toEqual([]);
    });

    /** Insomnia encodes its rows with encoding off too: sent raw, these would read as others. */
    it('spells the rows of a request with encoding off so they keep their meaning', () => {
        const resource = resourceOf({
            parameters: [rowOf('a=b&c', 'd=e&f %41 100% {{ _.x }}')],
            settings: {
                followRedirects: 'global',
                encodeUrl: false,
                rebuildPath: true,
                renderRequestBody: true,
                sendCookies: true,
                storeCookies: true,
            },
        });

        expect(resource.fields['query']).toMatchObject([
            { key: 'a%3Db%26c', value: 'd=e%26f %41 100%25 {{x}}' },
        ]);
    });

    /** Insomnia encodes a path value whole, an escape written in it too. */
    it.each([
        ['on', true, 'a/b?c %2541 100% {{x}}'],
        ['off', false, 'a%2Fb%3Fc %2541 100%25 {{x}}'],
    ])(
        'spells a path value so it leaves as Insomnia sends it, encoding %s',
        (_case, encodeUrl, value) => {
            const resource = resourceOf({
                url: 'https://a.test/:id',
                pathParameters: [rowOf('id', 'a/b?c %41 100% {{ _.x }}')],
                settings: {
                    followRedirects: 'global',
                    encodeUrl,
                    rebuildPath: true,
                    renderRequestBody: true,
                    sendCookies: true,
                    storeCookies: true,
                },
            });

            expect(resource.fields['pathParams']).toMatchObject([{ key: 'id', value }]);
        },
    );
});

describe('requestResourceOf: what a row says of itself', () => {
    it('keeps the description of each header and each parameter, and none when it is blank', () => {
        const resource = resourceOf({
            headers: [rowOf('Accept', 'a', { description: 'Qué acepta' }), rowOf('X', 'b')],
            parameters: [rowOf('page', '1', { description: 'Cuál' })],
        });

        expect(resource.fields).toMatchObject({
            headers: [
                { key: 'Accept', value: 'a', enabled: true, description: 'Qué acepta' },
                { key: 'X', value: 'b', enabled: true },
            ],
            query: [{ key: 'page', value: '1', enabled: true, description: 'Cuál' }],
        });
        expect(resource.fields['headers']).toEqual([
            expect.any(Object),
            { key: 'X', value: 'b', enabled: true },
        ]);
    });

    it('writes the `+` of a param as the `%2B` Insomnia sends, outside its tags', () => {
        const resource = resourceOf({
            parameters: [rowOf('a+b', 'c+d%20e'), rowOf('t', "{% base64 'x+y' %}+{{ _.z }}")],
        });

        expect(resource.fields['query']).toMatchObject([
            { key: 'a%2Bb', value: 'c%2Bd%20e' },
            { key: 't', value: "{% base64 'x+y' %}%2B{{z}}" },
        ]);
    });
});

describe('a segment Insomnia names a path param after', () => {
    it('is that param whole, and keeps its value', () => {
        const resource = resourceOf({
            url: 'https://api.test/:file.json',
            pathParameters: [rowOf('file.json', 'z')],
        });

        expect(resource.fields).toMatchObject({
            url: 'https://api.test/:file_json',
            pathParams: [{ key: 'file_json', value: 'z' }],
        });
    });
});
