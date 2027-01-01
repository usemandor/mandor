import { fitsFileName, type ItemOrigin } from '@mandor/schema';

import type { ExistingResource } from '../resource/existing-resource.js';
import { connectionClaimFingerprint } from '../resource/connection-claim-fingerprint.js';
import type { ImportResource } from '../resource/import-resource.js';
import type { ResourcePlace } from '../resource/resource-place.js';
import { fingerprintOf } from './fingerprint-of.js';
import { NAMED_FILES, type NamedFile } from './named-files.js';

/** How each place that names a file claims what it says, as its mapper did. */
const CLAIMS: Partial<
    Record<ResourcePlace, (name: string, fields: ImportResource['fields']) => string>
> = {
    connection: connectionClaimFingerprint,
    item: (name, fields) => fingerprintOf({ name, ...fields }),
};

/**
 * Moves each file that items and connections name (a GraphQL schema, a gRPC definition) off an id a stranger
 * holds. It keeps the id it arrives with while that id is free or holds what the same source
 * wrote; when a person's file, or another source's, sits on it, it takes an id drawn from its
 * source and its own id instead of raising a conflict. The id is drawn, not random, so the next
 * import of the same document finds it again and updates it in place. An item or connection of the
 * same source that names a file that moved names its new id. An id too long to name its files takes
 * the drawn one.
 */
export function placeNamedFiles(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
): readonly ImportResource[] {
    return NAMED_FILES.reduce((placing, file) => placeFiles(file, placing, existing), resources);
}

function placeFiles(
    file: NamedFile,
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
): readonly ImportResource[] {
    const held = existing.filter((each) => each.place === file.place);
    const moved = resources.map((resource) => placed(file, resource, held));
    const moves = movesOf(file, resources, moved);

    return moved.map((resource) => following(file, resource, moves));
}

/** A file that left the id it arrived with, for what of its source names that id. */
type Move = { origin: ItemOrigin; from: string; to: string };

function movesOf(
    file: NamedFile,
    before: readonly ImportResource[],
    after: readonly ImportResource[],
): Move[] {
    return after.flatMap((resource, index) => {
        const from = before[index]?.route;

        if (resource.place !== file.place || from === undefined || from === resource.route) {
            return [];
        }

        return [{ origin: resource.origin, from, to: resource.route }];
    });
}

/**
 * The resource with the id its file took. What it writes changed, so it claims it again, as its
 * mapper did: the next import draws the same id and finds it untouched.
 */
function following(
    file: NamedFile,
    resource: ImportResource,
    moves: readonly Move[],
): ImportResource {
    const named = file.named(resource.fields);
    const move = moves.find(
        (each) => each.from === named && sameOrigin(each.origin, resource.origin),
    );

    const claim = CLAIMS[resource.place];

    if (claim === undefined || move === undefined) {
        return resource;
    }

    const fields = file.renamed(resource.fields, move.to);

    return {
        ...resource,
        fields,
        origin: {
            ...resource.origin,
            fingerprint: claim(resource.name, fields),
        },
    };
}

function sameOrigin(left: ItemOrigin, right: ItemOrigin): boolean {
    return left.kind === right.kind && left.sourceId === right.sourceId;
}

function placed(
    file: NamedFile,
    resource: ImportResource,
    held: readonly ExistingResource[],
): ImportResource {
    if (resource.place !== file.place) {
        return resource;
    }

    return { ...resource, route: routeFor(file, resource, held) };
}

function routeFor(
    file: NamedFile,
    resource: ImportResource,
    existing: readonly ExistingResource[],
): string {
    const drawn = fingerprintOf({ source: resource.origin.sourceId, id: resource.route });
    const atDrawn = existing.find((each) => each.route === drawn);
    const atOwn = existing.find((each) => each.route === resource.route);

    if (!fitsFileName(`${resource.route}${file.extension}`)) {
        return drawn;
    }

    if (atDrawn !== undefined && sameSource(atDrawn, resource)) {
        return drawn;
    }

    return atOwn === undefined || sameSource(atOwn, resource) ? resource.route : drawn;
}

function sameSource(current: ExistingResource, resource: ImportResource): boolean {
    return (
        current.origin?.kind === resource.origin.kind &&
        current.origin.sourceId === resource.origin.sourceId
    );
}
