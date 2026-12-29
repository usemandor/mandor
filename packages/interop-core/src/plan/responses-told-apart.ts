import { responseRefOf } from '@mandor/schema';

import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import { responseFingerprint } from '../resource/response-resource.js';
import { homesByKey } from './aligned-by-key.js';
import { rehashed } from './models-told-apart.js';
import { sourceKey } from './source-key.js';

/** What a document calls a shared response, and what it is called where it lands. */
type Names = ReadonlyMap<string, string>;

/** What each response of one source is called where it lands, and which ones are there already. */
type Told = { names: Names; reused: ReadonlySet<string> };

type Standing = { name: string; said: string };

/** What an import knows of the responses where it lands, and of those the documents before bring. */
type Ground = {
    /** Every response there or on its way, by lowercased name. */
    taken: Map<string, Standing>;
    /** The response there that each arriving one wrote before, found by its origin. */
    homes: ReadonlyMap<ImportResource, ExistingResource>;
};

/** The response of that name, itself or numbered, that says the same. */
function sameOne(name: string, said: string, taken: Ground['taken']): string | undefined {
    const numbered = new RegExp(`^${name.replaceAll('.', '\\.')}(-\\d+)?$`, 'i');

    return [...taken.values()].find((each) => numbered.test(each.name) && each.said === said)?.name;
}

/** The first of `name`, `name-2`, `name-3`… that no response holds and no other one brought. */
function freeName(name: string, held: Ground['taken'], brought: ReadonlySet<string>): string {
    let wanted = name;

    for (
        let count = 2;
        held.has(wanted.toLowerCase()) || (wanted !== name && brought.has(wanted.toLowerCase()));
        count += 1
    ) {
        wanted = `${name}-${String(count)}`;
    }

    return wanted;
}

/**
 * The names of the responses of one source, which then count for the sources after it: the one it
 * wrote before keeps the name it has now, one that says what a response of its name says is that
 * one, and any other takes a name nobody holds.
 */
function told(responses: readonly ImportResource[], ground: Ground): Told {
    const brought = new Set(responses.map(({ name }) => name.toLowerCase()));
    const names = new Map<string, string>();
    const reused = new Set<string>();

    for (const response of responses) {
        const said = responseFingerprint(response.fields);
        const home = ground.homes.get(response)?.name;
        const there = home === undefined ? sameOne(response.name, said, ground.taken) : undefined;
        const given = home ?? there ?? freeName(response.name, ground.taken, brought);

        names.set(response.name, given);

        if (there === undefined) {
            ground.taken.set(given.toLowerCase(), { name: given, said });
        } else {
            reused.add(response.name);
        }
    }

    return { names, reused };
}

/** An entry of `examples`, calling its response by the name it lands with. */
function renamedEntry(entry: unknown, names: Names): unknown {
    const ref = responseRefOf(entry);
    const given = ref === undefined ? undefined : names.get(ref);

    return given === undefined || given === ref ? entry : { $ref: given };
}

/** A request whose examples call the responses by the names they land with. */
function calling(resource: ImportResource, names: Names): ImportResource {
    const examples: unknown = resource.fields['examples'];
    const held: unknown[] = Array.isArray(examples) ? examples : [];
    const renamed = held.map((entry) => renamedEntry(entry, names));

    if (renamed.every((entry, at) => entry === held[at])) {
        return resource;
    }

    const fields = { ...resource.fields, examples: renamed };

    return { ...resource, fields, origin: rehashed(resource, fields) };
}

/** A response under the name it lands with, hashed by what it says. */
function landing(resource: ImportResource, names: Names): ImportResource {
    const name = names.get(resource.name) ?? resource.name;
    const fingerprint = responseFingerprint(resource.fields);

    return { ...resource, name, route: name, origin: { ...resource.origin, fingerprint } };
}

function groundOf(
    responses: readonly ImportResource[],
    standing: readonly ExistingResource[],
): Ground {
    const taken = new Map(
        standing.map(({ name, fields = {} }) => [
            name.toLowerCase(),
            { name, said: responseFingerprint(fields) },
        ]),
    );

    return { taken, homes: homesByKey(responses, standing) };
}

/**
 * What an import brings, with its shared responses told apart from the ones there and from each
 * other, by the rule of the models. Every request of its source calls each by the name it lands
 * with.
 */
export function responsesToldApart(
    resources: readonly ImportResource[],
    standing: readonly ExistingResource[],
): readonly ImportResource[] {
    const responses = resources.filter(({ place }) => place === 'response');

    if (responses.length === 0) {
        return resources;
    }

    const ground = groundOf(responses, standing);
    const sources = Map.groupBy(responses, (resource) => sourceKey(resource.origin));
    const named = new Map(
        [...sources].map(([source, own]) => [source, told(own, ground)] as const),
    );

    return resources.flatMap((resource) => {
        const source = named.get(sourceKey(resource.origin));

        if (source === undefined) {
            return [resource];
        }

        if (resource.place !== 'response') {
            return [calling(resource, source.names)];
        }

        return source.reused.has(resource.name) ? [] : [landing(resource, source.names)];
    });
}
