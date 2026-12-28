import { withRefsRenamed } from '@mandor/validate';

import { saidByModel } from '../json-schema/model-nodes.js';
import { connectionClaimFingerprint } from '../resource/connection-claim-fingerprint.js';
import type { ImportResource } from '../resource/import-resource.js';
import { mapSchemaTexts, mapWrittenRefs } from '../workspace/schema-texts.js';
import { fingerprintOf } from './fingerprint-of.js';
import { type Arriving, reusedModels } from './reused-models.js';
import { sourceKey } from './source-key.js';

/** The models a workspace keeps or an import is about to bring: each schema by its name. */
type Schemas = ReadonlyMap<string, string>;

/** What a document calls a model, and what that model is called where it lands. */
type Names = ReadonlyMap<string, string>;

/** The first of `name`, `name-2`, `name-3`… that no model holds and no other model brought. */
function freeName(name: string, held: ReadonlySet<string>, brought: ReadonlySet<string>): string {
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

/** What each model of one source is called where it lands, and which ones are there already. */
function namesOf(arriving: Arriving): { names: Names; reused: ReadonlySet<string> } {
    const reused = reusedModels(arriving);
    const brought = new Set(arriving.models.map(({ name }) => name.toLowerCase()));
    const held = new Set(arriving.taken.keys());
    const names = new Map(reused);

    for (const { name } of arriving.models) {
        if (!reused.has(name)) {
            const given = freeName(name, held, brought);

            held.add(given.toLowerCase());
            names.set(name, given);
        }
    }

    return { names, reused: new Set(reused.keys()) };
}

/** The fingerprint of a resource hashed again, when its mapper hashed all of its fields. */
function rehashed(
    resource: ImportResource,
    fields: Record<string, unknown>,
): ImportResource['origin'] {
    const { name, origin } = resource;
    const hashes = [
        (all: Record<string, unknown>) => fingerprintOf({ name, ...all }),
        (all: Record<string, unknown>) => connectionClaimFingerprint(name, all),
    ];
    const hash = hashes.find((each) => each(resource.fields) === origin.fingerprint);

    return hash === undefined ? origin : { ...origin, fingerprint: hash(fields) };
}

/** A resource whose schemas call the models by the names they land with. */
function calling(resource: ImportResource, names: Names): ImportResource {
    const texts = mapSchemaTexts(resource.fields, (text) => withRefsRenamed(text, names));
    const fields = mapWrittenRefs(texts, (name) => names.get(name) ?? name);

    return fields === resource.fields
        ? resource
        : { ...resource, fields, origin: rehashed(resource, fields) };
}

/** A model under the name it lands with, hashed by what it says. */
function landing(resource: ImportResource, names: Names): ImportResource {
    const name = names.get(resource.name) ?? resource.name;
    const fields = mapSchemaTexts(resource.fields, (text) => withRefsRenamed(text, names));
    const origin = { ...resource.origin, fingerprint: fingerprintOf({ name, ...fields }) };

    return { ...resource, name, route: name, fields, origin };
}

function schemaOf({ fields }: ImportResource): string {
    return typeof fields['schema'] === 'string' ? fields['schema'] : '';
}

/**
 * What an import brings, with its models told apart from the ones there and from each other: a
 * model that says what one of its name already says is not brought again, one that says something
 * else takes another name, and every schema of its source calls it by the name it lands with.
 * The documents of one import are told apart one after another, in the order they come.
 */
export function modelsToldApart(
    resources: readonly ImportResource[],
    standing: Schemas,
): readonly ImportResource[] {
    const sources = Map.groupBy(
        resources.filter(({ place }) => place === 'model'),
        (resource) => sourceKey(resource.origin),
    );

    if (sources.size === 0) {
        return resources;
    }

    const taken = new Map(
        [...standing].map(([name, text]) => [
            name.toLowerCase(),
            { name, schema: saidByModel(text) },
        ]),
    );
    const told = new Map(
        [...sources].map(([source, models]) => {
            const arriving = models.map((model) => ({
                name: model.name,
                schema: saidByModel(schemaOf(model)),
            }));
            const { names, reused } = namesOf({ models: arriving, taken });

            for (const model of models.filter(({ name }) => !reused.has(name))) {
                const landed = landing(model, names);

                taken.set(landed.name.toLowerCase(), {
                    name: landed.name,
                    schema: saidByModel(schemaOf(landed)),
                });
            }

            return [source, { names, reused }] as const;
        }),
    );

    return resources.flatMap((resource) => {
        const source = told.get(sourceKey(resource.origin));

        if (source === undefined) {
            return [resource];
        }

        if (resource.place !== 'model') {
            return [calling(resource, source.names)];
        }

        return source.reused.has(resource.name) ? [] : [landing(resource, source.names)];
    });
}
