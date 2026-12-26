import { firstNameThat } from '../import/named-apart.js';
import { connectionClaimFingerprint } from '../resource/connection-claim-fingerprint.js';
import { environmentFingerprint } from '../resource/environment-fingerprint.js';
import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import type { ResourcePlace } from '../resource/resource-place.js';
import { variablesIn } from '../resource/variables-in.js';
import { connectionSaysAll, environmentSaysAll } from './says-all.js';
import { sourceKey } from './source-key.js';

type Fields = Readonly<Record<string, unknown>>;

/** What a person picks by its name alone, and how two of one name are compared. */
type PickedByName = {
    /** The fingerprint an import claims it with, read again because the name is part of it. */
    claim: (name: string, fields: Fields) => string;
    /** Whether the one that stands already says everything the other brings. */
    saysAll: (standing: Fields, brought: Fields) => boolean;
};

const PICKED_BY_NAME: Partial<Record<ResourcePlace, PickedByName>> = {
    connection: {
        claim: connectionClaimFingerprint,
        saysAll: connectionSaysAll,
    },
    environment: {
        claim: (name, fields) => environmentFingerprint({ name, variables: variablesIn(fields) }),
        saysAll: environmentSaysAll,
    },
};

/** What stands where a resource goes: what its own source wrote, and what is of anyone else. */
type Standing = { own: ExistingResource[]; others: ExistingResource[] };

function standingFor(
    { place, origin }: ImportResource,
    existing: readonly ExistingResource[],
): Standing {
    const source = sourceKey(origin);
    const { own = [], others = [] } = Object.groupBy(
        existing.filter((each) => each.place === place),
        (each) =>
            each.origin !== undefined && sourceKey(each.origin) === source ? 'own' : 'others',
    );

    return { own, others };
}

/** Whether something is called by this name, or was by an import that told it from another. */
function isCalled(name: string): (each: ExistingResource) => boolean {
    return (each) =>
        each.name === name || (each.origin !== undefined && each.name.startsWith(`${name} (`));
}

/** Whether someone else's already holds, under this name, everything the resource brings. */
function isThere(
    { route, name, fields }: ImportResource,
    { own, others }: Standing,
    { saysAll }: PickedByName,
): boolean {
    const called = isCalled(name);

    if (own.some((each) => each.route === route || called(each))) {
        return false;
    }

    return others.some(
        (each) => called(each) && each.fields !== undefined && saysAll(each.fields, fields),
    );
}

function underName(
    resource: ImportResource,
    name: string,
    { claim }: PickedByName,
): ImportResource {
    const fields = { ...resource.fields, name };

    return {
        ...resource,
        name,
        fields,
        origin: { ...resource.origin, fingerprint: claim(name, fields) },
    };
}

/**
 * The environments and the connections of a document next to those the workspace has, which a
 * person tells apart by their name alone. One the workspace already holds, under its name and
 * with everything it says, is not brought again: the documents of one workspace carry the same
 * environments each. One that meets another of its name takes the name of its document too. What
 * an earlier import of the same source wrote is its own, and is left for the plan to update.
 */
export function withNamesApart(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
    document: string,
): ImportResource[] {
    return resources.flatMap((resource) => {
        const picked = PICKED_BY_NAME[resource.place];

        if (picked === undefined) {
            return [resource];
        }

        const standing = standingFor(resource, existing);

        if (isThere(resource, standing, picked)) {
            return [];
        }

        const taken = new Set(standing.others.map((each) => each.name));

        if (!taken.has(resource.name)) {
            return [resource];
        }

        const { name } = resource;
        const apart = document === name ? name : `${name} (${document})`;

        return [
            underName(
                resource,
                firstNameThat(apart, (each) => !taken.has(each)),
                picked,
            ),
        ];
    });
}
