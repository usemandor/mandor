import type { ResponseExample } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { answeredOnRequests } from '../../src/plan/answered-on-requests.js';
import { fingerprintOf } from '../../src/plan/fingerprint-of.js';
import type { ImportResource } from '../../src/resource/import-resource.js';

function answer(name: string, status: string): ResponseExample {
    return { name, status, contentType: '', body: '' };
}

function resource(
    place: ImportResource['place'],
    route: string,
    fields: Record<string, unknown> = {},
): ImportResource {
    return {
        place,
        itemKind: place === 'item' ? 'request' : null,
        route,
        name: route,
        fields,
        origin: { kind: 'openapi', sourceId: 'shop', fingerprint: 'as-mapped' },
        degradations: [],
    };
}

const BROUGHT = [
    resource('collection', 'api', { responses: [answer('NoSession', '401')] }),
    resource('folder', 'api/orders', { responses: [answer('NoSuchThing', '404')] }),
    resource('item', 'api/orders/list', { method: 'GET', url: 'u' }),
    resource('item', 'api/orders/read', {
        method: 'GET',
        url: 'u',
        examples: [answer('NoSession', '200')],
        notInheritedResponses: ['404'],
    }),
];

function examplesOf(resources: readonly ImportResource[], route: string): unknown {
    const fields = resources.find((each) => each.route === route)?.fields;

    return (fields?.['examples'] as ResponseExample[] | undefined)?.map(({ name }) => name);
}

describe('an import that leaves a level as it stands', () => {
    it('gives its requests the responses the level will not say, hashed as written', () => {
        const made = answeredOnRequests(BROUGHT, new Map([['api', []]]));
        const list = made.find(({ route }) => route === 'api/orders/list');

        expect(examplesOf(made, 'api/orders/list')).toEqual(['NoSession']);
        expect(examplesOf(made, 'api/orders/read')).toEqual(['NoSession', 'NoSession (2)']);
        expect(list?.origin.fingerprint).toBe(fingerprintOf({ name: list?.name, ...list?.fields }));
    });

    it('leaves to the level every code it already says, whatever it says of it', () => {
        const kept = new Map([['api/orders', [answer('Theirs', '401'), answer('Mine', '404')]]]);

        expect(answeredOnRequests(BROUGHT, kept)).toEqual(BROUGHT);
    });

    it('changes nothing when every level takes what the document brings', () => {
        expect(answeredOnRequests(BROUGHT, new Map())).toBe(BROUGHT);
    });
});
