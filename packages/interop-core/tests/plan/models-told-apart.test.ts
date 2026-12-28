import { describe, expect, it } from 'vitest';

import {
    type ExistingResource,
    fingerprintOf,
    modelFingerprint,
    modelsToldApart,
    type ImportResource,
} from '../../src/index.js';
import { reusedModels } from '../../src/plan/reused-models.js';

function model(name: string, schema: unknown, sourceId = 'shop'): ImportResource {
    const fields = { schema: JSON.stringify(schema) };

    return {
        place: 'model',
        itemKind: null,
        route: name,
        name,
        fields,
        origin: {
            kind: 'openapi',
            sourceId,
            fingerprint: fingerprintOf({ name, ...fields }),
        },
        degradations: [],
    };
}

function request(body: unknown, sourceId = 'shop'): ImportResource {
    const fields = { method: 'POST', body: { mode: 'raw' }, bodySchema: JSON.stringify(body) };

    return {
        place: 'item',
        itemKind: 'http',
        route: 'orders/create',
        name: 'create',
        fields,
        origin: {
            kind: 'openapi',
            sourceId,
            fingerprint: fingerprintOf({ name: 'create', ...fields }),
        },
        degradations: [],
    };
}

function calls(name: string): { $ref: string } {
    return { $ref: name };
}

function holding(properties: Record<string, unknown>): Record<string, unknown> {
    return { type: 'object', properties };
}

function there(name: string, text: string, key?: string, sourceId = 'shop'): ExistingResource {
    return {
        place: 'model',
        route: name,
        name,
        fields: { schema: text },
        ...(key !== undefined && { origin: { kind: 'openapi', sourceId, key } }),
    };
}

function standing(models: Record<string, unknown>): ExistingResource[] {
    return Object.entries(models).map(([name, schema]) => there(name, JSON.stringify(schema)));
}

/** What comes out, each model by its name and each item by the schema of its body. */
function told(resources: readonly ImportResource[]): Record<string, unknown> {
    return Object.fromEntries(
        resources.map(({ place, name, fields }) => [
            name,
            JSON.parse(String(fields[place === 'model' ? 'schema' : 'bodySchema'])),
        ]),
    );
}

describe('models that arrive', () => {
    it('take their new name in the schemas kept as objects too', () => {
        const said = { ...request({}), fields: { headers: calls('Pet'), tags: [] } };
        const brought = [model('Pet', holding({})), said];
        const [, item] = modelsToldApart(brought, standing({ Pet: { type: 'string' } }));

        expect(item?.fields['headers']).toEqual(calls('Pet-2'));
    });

    it('are left as they are when nothing holds their names', () => {
        const brought = [model('Pet', holding({ owner: calls('Owner') })), model('Owner', {})];

        expect(modelsToldApart(brought, [])).toEqual(
            brought.map((resource) => ({
                ...resource,
                origin: {
                    ...resource.origin,
                    fingerprint: modelFingerprint({ schema: String(resource.fields['schema']) }),
                },
            })),
        );
    });

    it('are not brought again when one of the name says the same, however it is written', () => {
        const kept = [there('Pet', '{ "type": "object", /* a */ "properties": {} }')];
        const brought = [model('Pet', { properties: {}, type: 'object' }), request(calls('Pet'))];

        expect(told(modelsToldApart(brought, kept))).toEqual({ create: calls('Pet') });
    });

    it('take another name when the one of theirs says something else, and are followed', () => {
        const kept = standing({ Owner: { type: 'string' } });
        const brought = [
            model('Pet', holding({ owner: calls('Owner') })),
            model('Owner', { type: 'integer' }),
            request(holding({ all: { type: 'array', items: calls('Owner') } })),
        ];
        const out = modelsToldApart(brought, kept);

        expect(told(out)).toEqual({
            Pet: holding({ owner: calls('Owner-2') }),
            'Owner-2': { type: 'integer' },
            create: holding({ all: { type: 'array', items: calls('Owner-2') } }),
        });
        expect(out[2]?.origin.fingerprint).toBe(
            fingerprintOf({ name: 'create', ...out[2]?.fields }),
        );
    });

    it('are found again under the names an earlier import gave them, cycles included', () => {
        const pet = holding({ owner: calls('Owner') });
        const owner = holding({ pet: calls('Pet'), age: { type: 'integer' } });
        const kept = standing({
            Pet: holding({ owner: calls('Owner') }),
            Owner: holding({ pet: calls('Pet') }),
            'Pet-2': holding({ owner: calls('Owner-2') }),
            'Owner-2': holding({ pet: calls('Pet-2'), age: { type: 'integer' } }),
        });
        const brought = [model('Pet', pet), model('Owner', owner), request(calls('Pet'))];

        expect(told(modelsToldApart(brought, kept))).toEqual({ create: calls('Pet-2') });
    });

    it('take a new name when what they call takes one', () => {
        const kept = standing({
            Pet: holding({ owner: calls('Owner') }),
            Owner: { type: 'null' },
        });
        const brought = [model('Pet', holding({ owner: calls('Owner') })), model('Owner', {})];

        expect(modelsToldApart(brought, kept).map(({ name }) => name)).toEqual([
            'Pet-2',
            'Owner-2',
        ]);
    });

    it('of two documents share what says the same and keep apart what does not', () => {
        const brought = [
            model('Id', { type: 'string' }, 'one'),
            model('Page', holding({ id: calls('Id') }), 'one'),
            model('id', { type: 'integer' }, 'two'),
            model('Id-2', { type: 'boolean' }, 'two'),
            request(calls('id'), 'two'),
            model('Page', holding({ id: calls('Id') }), 'three'),
            model('Id', { type: 'string' }, 'three'),
        ];

        expect(told(modelsToldApart(brought, []))).toEqual({
            Id: { type: 'string' },
            Page: holding({ id: calls('Id') }),
            'id-3': { type: 'integer' },
            'Id-2': { type: 'boolean' },
            create: calls('id-3'),
        });
    });

    it('leave a text that is no JSON to be compared as it is', () => {
        const broken = { ...model('Pet', {}), fields: { schema: '{' } };

        expect(modelsToldApart([broken], [there('Pet', '{')])).toEqual([]);
    });
});

describe('a model its document wrote before', () => {
    const before = [
        there('Cliente', JSON.stringify(holding({})), 'Owner'),
        there('Pet', JSON.stringify(holding({ owner: calls('Cliente') })), 'Pet'),
    ];

    it('is that one under the name it has now, however its schema changed', () => {
        const brought = [
            model('Pet', holding({ owner: calls('Owner') })),
            model('Owner', { type: 'integer' }),
            request(calls('Owner')),
        ];
        const out = modelsToldApart(
            brought.map((resource) =>
                resource.place === 'model'
                    ? { ...resource, origin: { ...resource.origin, key: resource.name } }
                    : resource,
            ),
            before,
        );

        expect(told(out)).toEqual({
            Pet: holding({ owner: calls('Cliente') }),
            Cliente: { type: 'integer' },
            create: calls('Cliente'),
        });
        expect(out[1]?.route).toBe('Cliente');
    });

    it('is nobody else s to share, so a new one saying the same enters beside it', () => {
        const brought = [model('Cliente', holding({}))];

        expect(modelsToldApart(brought, before).map(({ name }) => name)).toEqual(['Cliente-2']);
    });

    it('is shared with another document, which finds it by what it says', () => {
        const brought = [
            model('Cliente', holding({}), 'other'),
            request(calls('Cliente'), 'other'),
        ];

        expect(told(modelsToldApart(brought, before))).toEqual({ create: calls('Cliente') });
    });
});

describe('the model an arriving one already is', () => {
    it('is none when it calls one that nothing there could be', () => {
        const models = [
            { name: 'Pet', schema: calls('Owner') },
            { name: 'Owner', schema: { type: 'string' } },
        ];
        const taken = new Map([['pet', { name: 'Pet', schema: calls('Owner') }]]);

        expect(reusedModels({ models, taken })).toEqual(new Map());
    });
});
