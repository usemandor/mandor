import { describe, expect, it } from 'vitest';

import { currentItemResource } from '../../src/plan/current-item-resource.js';
import { fingerprintOf } from '../../src/plan/fingerprint-of.js';
import { importPlan } from '../../src/plan/import-plan.js';
import type { ImportResource } from '../../src/resource/import-resource.js';

const origin = {
    kind: 'postman',
    sourceId: 'saga@1',
    fingerprint: 'as-the-mapper-drew-it',
} as const;

/** A request as a format brings one that keeps GraphQL as a body. */
function oldRequest(method: string): ImportResource {
    return {
        place: 'item',
        itemKind: 'request',
        route: 'saga/heroe',
        name: 'Heroe',
        fields: {
            method,
            url: '{{api}}/graphql',
            body: { type: 'graphql', query: '{ hero }', variables: '' },
            tags: ['saga'],
        },
        origin,
        degradations: [],
    };
}

describe('the items an import writes, in the form they are read in', () => {
    it('brings a request with a GraphQL body sent by POST in as a GraphQL request', () => {
        const current = currentItemResource(oldRequest('POST'));
        const fields = {
            url: '{{api}}/graphql',
            tags: ['saga'],
            graphql: { query: '{ hero }', variables: '' },
        };

        expect(current).toEqual({
            ...oldRequest('POST'),
            itemKind: 'graphql',
            fields,
            origin: { ...origin, fingerprint: fingerprintOf({ name: 'Heroe', ...fields }) },
        });
    });

    it('keeps a request sent by another method as one, with the JSON it sends as its body', () => {
        const current = currentItemResource(oldRequest('GET'));

        expect(current.itemKind).toBe('request');
        expect(current.fields['body']).toEqual({
            type: 'json',
            content: '{\n    "query": "{ hero }"\n}',
        });
        expect(current.origin.fingerprint).toBe(
            fingerprintOf({ name: 'Heroe', ...current.fields }),
        );
    });

    it('gives each `:name` of a url with no row an empty one, whatever format brought it', () => {
        const brought: ImportResource = {
            ...oldRequest('GET'),
            fields: {
                method: 'GET',
                url: '{{api}}/users/:id/posts/:post',
                pathParams: [{ enabled: true, key: 'post', value: '7' }],
            },
        };

        const current = currentItemResource(brought);

        expect(current.fields['pathParams']).toEqual([
            { enabled: true, key: 'post', value: '7' },
            { enabled: true, key: 'id', value: '' },
        ]);
        expect(current.origin.fingerprint).toBe(
            fingerprintOf({ name: 'Heroe', ...current.fields }),
        );
        expect(currentItemResource(current)).toBe(current);
    });

    it('names apart the examples that share a name, as the write will, before it claims them', () => {
        const brought: ImportResource = {
            ...oldRequest('GET'),
            fields: { method: 'GET', examples: [{ name: '200' }, { name: '200' }] },
        };

        const current = currentItemResource(brought);

        expect(current.fields['examples']).toEqual([{ name: '200' }, { name: '200 (2)' }]);
        expect(current.origin.fingerprint).toBe(
            fingerprintOf({ name: 'Heroe', ...current.fields }),
        );
    });

    it('leaves alone what reads as it is written, its fingerprint as its mapper drew it', () => {
        const message: ImportResource = {
            ...oldRequest('POST'),
            itemKind: 'message',
            fields: { channel: 'pedidos' },
        };
        const folder: ImportResource = { ...message, place: 'folder', itemKind: null };

        expect(currentItemResource(message)).toBe(message);
        expect(currentItemResource(folder)).toBe(folder);
    });

    it('plans the GraphQL request it brings in', () => {
        const plan = importPlan([oldRequest('post')], [], () => 'minted');

        expect(plan.entries[0]?.resource?.itemKind).toBe('graphql');
    });
});
