import { describe, expect, it } from 'vitest';

import {
    fingerprintOf,
    importPlan,
    withFreeRoutes,
    type ExistingResource,
    type ImportResource,
    type ResourcePlace,
} from '../../src/index.js';

const MINE = { kind: 'postman', sourceId: 'shop' } as const;

function resource(
    place: ResourcePlace,
    route: string,
    fields: Record<string, unknown> = {},
): ImportResource {
    return {
        place,
        itemKind: place === 'item' ? 'http' : null,
        route,
        name: place === 'collection' ? 'Shop' : route,
        fields,
        origin: MINE,
        degradations: [],
    };
}

/** Something a person made: it names no origin. */
function theirs(place: ResourcePlace, route: string): ExistingResource {
    return { place, route, name: route };
}

function own(place: ResourcePlace, route: string, name = route): ExistingResource {
    return { place, route, name, origin: MINE };
}

function doc(route: string, text: string): ImportResource {
    return resource('doc', route, { text });
}

function standingDoc(route: string, text: string): ExistingResource {
    return { place: 'doc', route, name: route, fingerprint: fingerprintOf({ text }) };
}

function routesOf(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
): string[] {
    return withFreeRoutes(resources, existing).map((each) => each.route);
}

describe('withFreeRoutes', () => {
    it('moves what a person holds the route of to the first free one', () => {
        expect(
            routesOf(
                [resource('environment', 'prod'), resource('connection', 'live')],
                [
                    theirs('environment', 'prod'),
                    theirs('environment', 'prod-2'),
                    theirs('connection', 'live'),
                ],
            ),
        ).toEqual(['prod-3', 'live-2']);
    });

    it('stops at the route its own source already holds', () => {
        expect(
            routesOf(
                [resource('environment', 'prod')],
                [theirs('environment', 'prod'), own('environment', 'prod-2')],
            ),
        ).toEqual(['prod-2']);
    });

    it('returns the very same resources when nothing stands in the way', () => {
        const resources = [resource('environment', 'prod')];

        expect(withFreeRoutes(resources, [own('environment', 'prod')])).toEqual(resources);
    });

    it('never takes a route another resource of the document brings', () => {
        expect(
            routesOf(
                [resource('environment', 'prod'), resource('environment', 'prod-2')],
                [theirs('environment', 'prod')],
            ),
        ).toEqual(['prod-3', 'prod-2']);
    });

    it('looks at an item where its collection will land, and answers where it came from', () => {
        const moved = routesOf(
            [resource('collection', 'shop'), resource('item', 'shop/list')],
            [own('collection', 'renamed', 'Shop'), theirs('item', 'renamed/list')],
        );

        expect(moved).toEqual(['shop', 'shop/list-2']);
    });

    it('moves nothing inside a collection that is new', () => {
        const moved = routesOf(
            [resource('collection', 'shop'), resource('item', 'shop/list')],
            [theirs('collection', 'shop'), theirs('item', 'shop/list')],
        );

        expect(moved).toEqual(['shop', 'shop/list']);
    });

    it('moves an item off a folder of its name, and never a folder', () => {
        const moved = routesOf(
            [
                resource('collection', 'shop'),
                resource('item', 'shop/users'),
                resource('folder', 'shop/admin'),
            ],
            [
                own('collection', 'shop', 'Shop'),
                theirs('folder', 'shop/users'),
                theirs('folder', 'shop/admin'),
            ],
        );

        expect(moved).toEqual(['shop', 'shop/users-2', 'shop/admin']);
    });

    it('tells no case nor accent form apart, as two systems of three do not', () => {
        const composed = 'caf\u00e9.md';
        const apart = 'cafe\u0301.md';

        expect(
            routesOf(
                [doc('Readme.md', 'a'), doc(apart, 'b')],
                [standingDoc('readme.md', 'theirs'), standingDoc(composed, 'theirs')],
            ),
        ).toEqual(['Readme-2.md', 'cafe\u0301-2.md']);
    });

    it('leaves out a note the workspace already holds, wherever it ended up', () => {
        const existing = [standingDoc('readme.md', 'theirs'), standingDoc('readme-2.md', 'mine')];

        expect(routesOf([doc('readme.md', 'theirs')], existing)).toEqual([]);
        expect(routesOf([doc('readme.md', 'mine')], existing)).toEqual([]);
        expect(routesOf([doc('readme.md', 'new')], existing)).toEqual(['readme-3.md']);
    });

    it('makes a connection name the environment where it moved', () => {
        const [, connection] = withFreeRoutes(
            [
                resource('environment', 'prod'),
                resource('connection', 'live', { environmentId: 'prod' }),
            ],
            [theirs('environment', 'prod')],
        );

        expect(connection?.fields['environmentId']).toBe('prod-2');
    });

    it('keeps a moved name short enough to be a file', () => {
        const long = 'a'.repeat(250);
        const [moved] = withFreeRoutes(
            [resource('environment', long)],
            [theirs('environment', long)],
        );

        expect(moved?.route).toBe(`${'a'.repeat(248)}-2`);
    });

    it('leaves no conflict in the plan of what it moved', () => {
        const resources = [
            resource('collection', 'shop'),
            resource('item', 'shop/list'),
            resource('environment', 'prod'),
            doc('readme.md', 'new'),
        ];
        const existing = [
            own('collection', 'shop', 'Shop'),
            theirs('item', 'shop/list'),
            theirs('environment', 'prod'),
            standingDoc('readme.md', 'theirs'),
        ];
        const plan = importPlan(withFreeRoutes(resources, existing), existing, () => 'minted');

        expect(plan.entries.map((each) => each.class)).toEqual(['update', 'add', 'add', 'add']);
    });

    it('takes five thousand taken routes in one go', () => {
        const items = Array.from({ length: 5000 }, (_, at) => `shop/i${String(at)}`);
        const moved = routesOf(
            [resource('collection', 'shop'), ...items.map((route) => resource('item', route))],
            [own('collection', 'shop', 'Shop'), ...items.map((route) => theirs('item', route))],
        );

        expect(moved.at(-1)).toBe('shop/i4999-2');
    });
});
