import { fitsFileName, type ItemOrigin } from '@mandor/schema';

import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import { fingerprintOf } from './fingerprint-of.js';

/**
 * Moves each GraphQL schema of an import off an id a stranger holds. A schema keeps the id it
 * arrives with while that id is free or holds what the same source wrote; when a person's schema,
 * or another source's, sits on it, the schema takes an id drawn from its source and its own id
 * instead of raising a conflict. The id is drawn, not random, so the next import of the same
 * document finds it again and updates it in place. An item of the same source that names a schema
 * that moved names its new id. An id too long to name the files of a schema takes the drawn one.
 */
export function placeGraphqlSchemas(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
): readonly ImportResource[] {
    const schemas = existing.filter((each) => each.place === 'graphql-schema');
    const moved = resources.map((resource) => placed(resource, schemas));
    const moves = movesOf(resources, moved);

    return moved.map((resource) => following(resource, moves));
}

/** A schema that left the id it arrived with, for the items of its source that name that id. */
type Move = { origin: ItemOrigin; from: string; to: string };

function movesOf(before: readonly ImportResource[], after: readonly ImportResource[]): Move[] {
    return after.flatMap((resource, index) => {
        const from = before[index]?.route;

        if (resource.place !== 'graphql-schema' || from === undefined || from === resource.route) {
            return [];
        }

        return [{ origin: resource.origin, from, to: resource.route }];
    });
}

/**
 * The item with the id its schema took. What it writes changed, so it hashes it again, the name
 * and the fields, as its mapper did: the next import draws the same id and finds it untouched.
 */
function following(resource: ImportResource, moves: readonly Move[]): ImportResource {
    const named = resource.fields['schema'];
    const move = moves.find(
        (each) => each.from === named && sameOrigin(each.origin, resource.origin),
    );

    if (resource.place !== 'item' || move === undefined) {
        return resource;
    }

    const fields = { ...resource.fields, schema: move.to };

    return {
        ...resource,
        fields,
        origin: {
            ...resource.origin,
            fingerprint: fingerprintOf({ name: resource.name, ...fields }),
        },
    };
}

function sameOrigin(left: ItemOrigin, right: ItemOrigin): boolean {
    return left.kind === right.kind && left.sourceId === right.sourceId;
}

function placed(resource: ImportResource, schemas: readonly ExistingResource[]): ImportResource {
    if (resource.place !== 'graphql-schema') {
        return resource;
    }

    return { ...resource, route: routeFor(resource, schemas) };
}

function routeFor(schema: ImportResource, existing: readonly ExistingResource[]): string {
    const drawn = fingerprintOf({ source: schema.origin.sourceId, id: schema.route });
    const atDrawn = existing.find((each) => each.route === drawn);
    const atOwn = existing.find((each) => each.route === schema.route);

    if (!fitsFileName(`${schema.route}.graphql`)) {
        return drawn;
    }

    if (atDrawn !== undefined && sameSource(atDrawn, schema)) {
        return drawn;
    }

    return atOwn === undefined || sameSource(atOwn, schema) ? schema.route : drawn;
}

function sameSource(current: ExistingResource, schema: ImportResource): boolean {
    return (
        current.origin?.kind === schema.origin.kind &&
        current.origin.sourceId === schema.origin.sourceId
    );
}
