import {
    responseCodeOf,
    responseExampleSchema,
    type CollectionItem,
    type ResponseExample,
    type ResponseLevel,
} from '@mandor/schema';

import type { ImportResource } from '../resource/import-resource.js';
import { takenResponses, withResponsesApart } from '../workspace/with-taken-responses.js';
import { withFields } from './current-item-resource.js';

const RESPONSES = responseExampleSchema.array().catch([]);

/** The responses of each level, by its route. */
type ByRoute = ReadonlyMap<string, readonly ResponseExample[]>;

/** The levels over a route, the closest first. */
function levelsOver(route: string, responses: ByRoute): ResponseLevel[] {
    const parts = route.split('/');

    return parts.slice(1).map((_, index) => ({
        settings: { responses: responses.get(parts.slice(0, -1 - index).join('/')) },
    }));
}

function answered(resource: ImportResource, brought: ByRoute, standing: ByRoute): ImportResource {
    const { place, itemKind, route, name, fields } = resource;

    if (place !== 'item' || itemKind === null) {
        return resource;
    }

    const item: CollectionItem = { kind: itemKind, name, tags: [], body: fields };
    const reached = new Set(
        takenResponses(item, levelsOver(route, standing)).map(({ status }) =>
            responseCodeOf(status),
        ),
    );
    const missing = takenResponses(item, levelsOver(route, brought)).filter(
        ({ status }) => !reached.has(responseCodeOf(status)),
    );

    return missing.length === 0
        ? resource
        : withFields(resource, withResponsesApart(item, missing).body);
}

/**
 * The resources of an import that leaves some level as it stands: `kept` holds the responses that
 * stay there, by route. A request the document answers from such a level takes what the level will
 * not say as its own, so it documents what the document says of it.
 */
export function answeredOnRequests(
    resources: readonly ImportResource[],
    kept: ByRoute,
): readonly ImportResource[] {
    if (kept.size === 0) {
        return resources;
    }

    const brought: ByRoute = new Map(
        resources
            .filter(({ place }) => place === 'collection' || place === 'folder')
            .map(({ route, fields }) => [route, RESPONSES.parse(fields['responses'])]),
    );
    const standing: ByRoute = new Map([...brought, ...kept]);

    return resources.map((resource) => answered(resource, brought, standing));
}
