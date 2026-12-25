import { describe, expect, it } from 'vitest';

import {
    connectionClaimFingerprint,
    environmentFingerprint,
    withNamesApart,
    type ExistingResource,
    type ImportResource,
} from '../../src/index.js';

type Variable = { name: string; value: string; enabled: boolean; secret: boolean };

function variable(name: string, value: string, more: Partial<Variable> = {}): Variable {
    return { name, value, enabled: true, secret: false, ...more };
}

const BASE = variable('base', 'https://a.test');

function environment(name: string, variables: Variable[], sourceId = 'orders'): ImportResource {
    return {
        place: 'environment',
        itemKind: null,
        route: name.toLowerCase(),
        name,
        fields: { name, variables },
        origin: {
            kind: 'bruno',
            sourceId,
            fingerprint: environmentFingerprint({ name, variables }),
        },
        degradations: [],
    };
}

function connection(fields: Record<string, unknown>, sourceId = 'orders'): ImportResource {
    const all = { name: 'Live', url: 'wss://a.test', transport: 'websocket', headers: [] };
    const whole = { ...all, ...fields };

    return {
        place: 'connection',
        itemKind: null,
        route: 'live',
        name: whole.name,
        fields: whole,
        origin: {
            kind: 'asyncapi',
            sourceId,
            fingerprint: connectionClaimFingerprint(whole.name, whole),
        },
        degradations: [],
    };
}

/** What the workspace holds once an import wrote a resource. */
function written(resource: ImportResource, more: Partial<ExistingResource> = {}): ExistingResource {
    const { place, route, name, origin, fields } = resource;

    return { place, route, name, origin, fields, ...more };
}

function named(resources: readonly ImportResource[]): string[] {
    return resources.map((resource) => resource.name);
}

describe('the environments and connections of a document next to those that stand', () => {
    it('leaves alone what meets no other of its name, and what is not picked by name', () => {
        const item: ImportResource = { ...environment('Prod', []), place: 'item' };
        const brought = [environment('Prod', [BASE]), item];
        const standing = [
            written(environment('Local', [], 'billing')),
            written(environment('Prod', [], 'billing'), { place: 'connection' }),
        ];

        expect(withNamesApart(brought, standing, 'Orders')).toEqual(brought);
    });

    it('does not bring again what the workspace already says, whoever wrote it', () => {
        const mine = written(environment('Prod', [BASE, variable('more', '1')]), {
            route: 'k3j2',
            origin: undefined,
        });

        expect(withNamesApart([environment('Prod', [BASE])], [mine], 'Orders')).toEqual([]);
    });

    it('tells one of the same name and other values by the name of its document', () => {
        const other = written(environment('Prod', [variable('base', 'https://b.test')], 'billing'));
        const [told] = withNamesApart([environment('Prod', [BASE])], [other], 'Orders');

        expect(told).toMatchObject({
            name: 'Prod (Orders)',
            route: 'prod',
            fields: { name: 'Prod (Orders)', variables: [BASE] },
        });
        expect(told?.origin.fingerprint).toBe(
            environmentFingerprint({ name: 'Prod (Orders)', variables: [BASE] }),
        );
    });

    it('numbers it when the document is called as the environment, or the name is taken too', () => {
        const others = ['Prod', 'Prod (Orders)'].map((name) =>
            written(environment(name, [variable('base', name)], 'billing')),
        );
        const brought = [environment('Prod', [BASE])];

        expect(named(withNamesApart(brought, others, 'Prod'))).toEqual(['Prod (2)']);
        expect(named(withNamesApart(brought, others, 'Orders'))).toEqual(['Prod (Orders) (2)']);
    });

    it('finds the one an earlier document brought under another name', () => {
        const told = written(environment('Prod (Billing)', [BASE], 'billing'));
        const mine = written(environment('Prod (old)', [BASE]), { origin: undefined });
        const brought = [environment('Prod', [BASE])];

        expect(withNamesApart(brought, [told], 'Orders')).toEqual([]);
        expect(withNamesApart(brought, [mine], 'Orders')).toEqual(brought);
    });

    it('leaves what its own source wrote to the update, under the name that tells it apart', () => {
        const other = written(environment('Prod', [BASE], 'billing'));
        const own = written(environment('Prod (Orders)', [BASE]), { route: 'prod-2' });
        const brought = [environment('Prod', [BASE])];

        expect(named(withNamesApart(brought, [other, own], 'Orders'))).toEqual(['Prod (Orders)']);
        expect(named(withNamesApart(brought, [own], 'Orders'))).toEqual(['Prod']);
        expect(
            named(
                withNamesApart(
                    brought,
                    [written(environment('X', []), { route: 'prod' })],
                    'Orders',
                ),
            ),
        ).toEqual(['Prod']);
    });

    it('never takes for another one that brings the value of a secret, or a variable off', () => {
        const there = written(
            environment('Prod', [variable('key', '', { secret: true }), BASE], 'billing'),
        );
        const blank = environment('Prod', [variable('key', '', { secret: true })]);
        const filled = environment('Prod', [variable('key', 's3cr3t', { secret: true })]);
        const off = environment('Prod', [{ ...BASE, enabled: false }]);

        expect(withNamesApart([blank], [there], 'Orders')).toEqual([]);
        expect(named(withNamesApart([filled], [there], 'Orders'))).toEqual(['Prod (Orders)']);
        expect(named(withNamesApart([off], [there], 'Orders'))).toEqual(['Prod (Orders)']);
    });

    it('compares a connection by what the document says of it, whatever a person added', () => {
        const same = connection({}, 'billing');
        const there = written(same, { fields: { ...same.fields, environmentId: 'prod' } });

        expect(withNamesApart([connection({})], [there], 'Orders')).toEqual([]);

        const [told] = withNamesApart([connection({ url: 'wss://b.test' })], [there], 'Orders');

        expect(told).toMatchObject({ name: 'Live (Orders)', fields: { name: 'Live (Orders)' } });
        expect(told?.origin.fingerprint).toBe(
            connectionClaimFingerprint('Live (Orders)', {
                name: 'Live (Orders)',
                url: 'wss://b.test',
                transport: 'websocket',
                headers: [],
            }),
        );
        expect(
            named(withNamesApart([connection({ description: 'the live one' })], [there], 'Orders')),
        ).toEqual(['Live (Orders)']);
    });

    it('cannot tell what one says that the workspace could not read', () => {
        const unread = written(environment('Prod', [BASE], 'billing'), { fields: undefined });

        expect(named(withNamesApart([environment('Prod', [BASE])], [unread], 'Orders'))).toEqual([
            'Prod (Orders)',
        ]);
    });

    it('takes variables that are not a list for none', () => {
        const odd: ImportResource = {
            ...environment('Prod', []),
            fields: { name: 'Prod', variables: 'none' },
        };

        expect(withNamesApart([odd], [written(environment('Prod', [], 'x'))], 'Orders')).toEqual(
            [],
        );
    });
});
