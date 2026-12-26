import { SEGMENT } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { fingerprintOf } from '../../src/plan/fingerprint-of.js';
import { importPlan } from '../../src/plan/import-plan.js';
import { placeGraphqlSchemas } from '../../src/plan/place-graphql-schemas.js';
import type { ExistingResource } from '../../src/resource/existing-resource.js';
import type { ImportResource } from '../../src/resource/import-resource.js';

const origin = { kind: 'mandor', sourceId: 'tienda' } as const;

function schema(route: string): ImportResource {
    return {
        place: 'graphql-schema',
        itemKind: null,
        route,
        name: 'Saga',
        fields: { name: 'Saga', sdl: 'scalar A' },
        origin,
        degradations: [],
    };
}

function held(route: string, by?: ExistingResource['origin']): ExistingResource {
    return { place: 'graphql-schema', route, name: 'Saga', origin: by };
}

function mint(): string {
    return 'k3m9x2q7a4bd';
}

/** The id the schema takes when a stranger holds its own. */
function drawnFor(route: string): string {
    const [placed] = placeGraphqlSchemas([schema(route)], [held(route)]);

    return placed?.route ?? '';
}

describe('where the GraphQL schemas of an import land', () => {
    it('keeps the id a schema arrives with while nobody holds it', () => {
        expect(placeGraphqlSchemas([schema('saga')], [])).toEqual([schema('saga')]);
    });

    it('keeps the id the same source wrote before, as an update', () => {
        const plan = importPlan([schema('saga')], [held('saga', origin)], mint);

        expect(plan.entries.map(({ class: kind, route }) => [kind, route])).toEqual([
            ['update', 'saga'],
        ]);
    });

    it('moves off an id a person holds to one of its own, with no conflict', () => {
        const plan = importPlan([schema('saga')], [held('saga')], mint);
        const [entry] = plan.entries;

        expect(entry?.class).toBe('add');
        expect(entry?.route).not.toBe('saga');
        expect(SEGMENT.test(entry?.route ?? '')).toBe(true);
    });

    it('moves off an id another source holds', () => {
        const other = { kind: 'mandor', sourceId: 'otra' } as const;

        expect(placeGraphqlSchemas([schema('saga')], [held('saga', other)])[0]?.route).toBe(
            drawnFor('saga'),
        );
    });

    it('finds the id it moved to on the next import of the same document', () => {
        const drawn = drawnFor('saga');
        const plan = importPlan([schema('saga')], [held('saga'), held(drawn, origin)], mint);

        expect(plan.entries.map(({ class: kind, route }) => [kind, route])).toEqual([
            ['update', drawn],
        ]);
    });

    it('stays on the id it moved to once the id it arrived with is free again', () => {
        const drawn = drawnFor('saga');

        expect(placeGraphqlSchemas([schema('saga')], [held(drawn, origin)])[0]?.route).toBe(drawn);
    });

    it('draws a different id for each schema and each source', () => {
        const fromOther = placeGraphqlSchemas(
            [{ ...schema('saga'), origin: { kind: 'mandor', sourceId: 'otra' } }],
            [held('saga')],
        );

        expect(drawnFor('saga')).not.toBe(drawnFor('ventas'));
        expect(fromOther[0]?.route).not.toBe(drawnFor('saga'));
    });

    it('moves the items of its source that name it to its new id, hashing what they write', () => {
        const fields = { url: '{{api}}/graphql', graphql: { query: '{ a }' }, schema: 'saga' };
        const item: ImportResource = {
            place: 'item',
            itemKind: 'graphql',
            route: 'tienda/heroe',
            name: 'Heroe',
            fields,
            origin: { ...origin, fingerprint: fingerprintOf({ name: 'Heroe', ...fields }) },
            degradations: [],
        };
        const stranger: ImportResource = {
            ...item,
            route: 'tienda/otro',
            origin: { kind: 'mandor', sourceId: 'otra' },
        };
        const [, moved, untouched] = placeGraphqlSchemas(
            [schema('saga'), item, stranger],
            [held('saga')],
        );
        const written = { ...fields, schema: drawnFor('saga') };

        expect(moved?.fields).toEqual(written);
        expect(moved?.origin.fingerprint).toBe(fingerprintOf({ name: 'Heroe', ...written }));
        expect(untouched).toBe(stranger);
        expect(placeGraphqlSchemas([schema('saga'), item], [])[1]).toBe(item);
    });

    /** Its SDL is a `.graphql`, three bytes longer than `.yaml`: the longest ids do not fit it. */
    it('moves off an id too long to name the files of a schema, items and all', () => {
        const long = 'a'.repeat(250);
        const item: ImportResource = {
            place: 'item',
            itemKind: 'graphql',
            route: 'tienda/heroe',
            name: 'Heroe',
            fields: { schema: long },
            origin,
            degradations: [],
        };
        const [placed, following] = placeGraphqlSchemas([schema(long), item], []);

        expect(placed?.route).toBe(fingerprintOf({ source: 'tienda', id: long }));
        expect(following?.fields).toEqual({ schema: placed?.route });
        expect(placeGraphqlSchemas([schema('a'.repeat(247))], [])[0]?.route).toBe('a'.repeat(247));
    });

    it('reads only schemas in the way, and leaves every other resource alone', () => {
        const environment: ImportResource = { ...schema('saga'), place: 'environment' };
        const inTheWay: ExistingResource = { ...held('saga'), place: 'environment' };

        expect(placeGraphqlSchemas([environment, schema('saga')], [inTheWay])).toEqual([
            environment,
            schema('saga'),
        ]);
    });
});
