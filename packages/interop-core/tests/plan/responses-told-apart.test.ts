// The shared responses of an import, told apart by the rule of the models: `responses-told-apart`.
import { describe, expect, it } from 'vitest';

import {
    type ExistingResource,
    fingerprintOf,
    type ImportResource,
    responseResourceOf,
    responsesToldApart,
} from '../../src/index.js';

function shared(name: string, body: string, sourceId = 'shop'): ImportResource {
    const response = { name, status: '401', contentType: '', body };

    return responseResourceOf(response, { kind: 'openapi', sourceId });
}

function request(ref: string, sourceId = 'shop'): ImportResource {
    const fields = { examples: [{ $ref: ref }] };
    const fingerprint = fingerprintOf({ name: 'list', ...fields });

    return {
        place: 'item',
        itemKind: 'request',
        route: 'orders/list',
        name: 'list',
        fields,
        origin: { kind: 'openapi', sourceId, fingerprint },
        degradations: [],
    };
}

function there(name: string, body: string, key?: string): ExistingResource {
    return {
        place: 'response',
        route: name,
        name,
        fields: { status: '401', body },
        ...(key !== undefined && { origin: { kind: 'openapi', sourceId: 'shop', key } }),
    };
}

function namesOf(resources: readonly ImportResource[]) {
    return resources.map(({ place, name, fields }) => [place, name, fields['examples']]);
}

describe('the shared responses of an import', () => {
    it('leaves an import with none as it came', () => {
        const resources = [request('Denied')];

        expect(responsesToldApart(resources, [])).toBe(resources);
    });

    it('takes the one there that says the same, and brings nothing', () => {
        const told = responsesToldApart(
            [shared('Denied', 'no'), request('Denied')],
            [there('denied', 'no')],
        );

        expect(namesOf(told)).toEqual([['item', 'list', [{ $ref: 'denied' }]]]);
    });

    it('gives another name to one that says else, in its requests too', () => {
        const told = responsesToldApart(
            [shared('Denied', 'new'), request('Denied')],
            [there('Denied', 'old')],
        );

        expect(namesOf(told)).toEqual([
            ['response', 'Denied-2', undefined],
            ['item', 'list', [{ $ref: 'Denied-2' }]],
        ]);
        expect(told[1]?.origin.fingerprint).toBe(
            fingerprintOf({ name: 'list', examples: [{ $ref: 'Denied-2' }] }),
        );
    });

    it('keeps the name the person gave to one it wrote before', () => {
        const told = responsesToldApart(
            [shared('Denied', 'no'), request('Denied')],
            [there('NoEntry', 'no', 'Denied')],
        );

        expect(namesOf(told)).toEqual([
            ['response', 'NoEntry', undefined],
            ['item', 'list', [{ $ref: 'NoEntry' }]],
        ]);
    });

    it('tells apart two sources that bring one name and say else', () => {
        const told = responsesToldApart(
            [shared('Denied', 'a'), shared('Denied', 'b', 'other'), request('Denied', 'other')],
            [],
        );

        expect(namesOf(told)).toEqual([
            ['response', 'Denied', undefined],
            ['response', 'Denied-2', undefined],
            ['item', 'list', [{ $ref: 'Denied-2' }]],
        ]);
    });
});
