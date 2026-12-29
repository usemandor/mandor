import { withRefsRenamed } from '@mandor/validate';

import { saidByModel } from '../json-schema/model-nodes.js';
import { connectionClaimFingerprint } from '../resource/connection-claim-fingerprint.js';
import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import { modelFingerprint } from '../resource/model-resource.js';
import { mapSchemaTexts, mapWrittenRefs } from '../workspace/schema-texts.js';
import { homesByKey } from './aligned-by-key.js';
import { fingerprintOf } from './fingerprint-of.js';
import { type Arriving, reusedModels } from './reused-models.js';
import { sourceKey } from './source-key.js';

/** What a document calls a model, and what that model is called where it lands. */
type Names = ReadonlyMap<string, string>;

/** What each model of one source is called where it lands, and which ones are there already. */
type Told = { names: Names; reused: ReadonlySet<string> };

/** The first of `name`, `name-2`, `name-3`… that nothing holds and no other one brought. */
export function freeName(
    name: string,
    held: Pick<ReadonlySet<string>, 'has'>,
    brought: ReadonlySet<string>,
): string {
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

function schemaOf({ fields }: { fields?: ExistingResource['fields'] }): string {
    const schema = fields?.['schema'];

    return typeof schema === 'string' ? schema : '';
}

/** What an import knows of the models where it lands, and of those the documents before bring. */
type Ground = {
    /** Every model there or on its way, by lowercased name, as data. */
    taken: Map<string, { name: string; schema: unknown }>;
    standing: readonly ExistingResource[];
    /** The model there that each arriving one wrote before, found by its origin. */
    homes: ReadonlyMap<ImportResource, ExistingResource>;
};

function groundOf(
    models: readonly ImportResource[],
    standing: readonly ExistingResource[],
): Ground {
    const taken = new Map(
        standing.map(({ name, fields }) => [
            name.toLowerCase(),
            { name, schema: saidByModel(schemaOf({ fields })) },
        ]),
    );

    return { taken, standing, homes: homesByKey(models, standing) };
}

/**
 * The models a source may share: all but those it wrote itself, which it finds by their origin
 * and writes over.
 */
function sharedWith({ taken, standing }: Ground, source: string): Arriving['taken'] {
    const own = new Set(
        standing
            .filter(({ origin }) => origin !== undefined && sourceKey(origin) === source)
            .map(({ name }) => name.toLowerCase()),
    );

    return new Map([...taken].filter(([name]) => !own.has(name)));
}

/**
 * The names of the models of one source: the one it wrote before keeps the name it has now, one
 * that says what a model there says is that model, and any other takes a name nobody holds.
 */
function namesOf(models: readonly ImportResource[], source: string, ground: Ground): Told {
    const known = new Map(
        models.flatMap((model) => {
            const home = ground.homes.get(model);

            return home === undefined ? [] : [[model.name, home.name] as const];
        }),
    );
    const arriving = models
        .filter(({ name }) => !known.has(name))
        .map((model) => ({ name: model.name, schema: saidByModel(schemaOf(model)) }));
    const reused = reusedModels({ models: arriving, taken: sharedWith(ground, source), known });
    const brought = new Set(models.map(({ name }) => name.toLowerCase()));
    const held = new Set(ground.taken.keys());
    const names = new Map([...known, ...reused]);

    for (const { name } of arriving) {
        if (!reused.has(name)) {
            const given = freeName(name, held, brought);

            held.add(given.toLowerCase());
            names.set(name, given);
        }
    }

    return { names, reused: new Set(reused.keys()) };
}

/** The fingerprint of a resource hashed again, when its mapper hashed all of its fields. */
export function rehashed(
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
    const said = { ...resource, fields };
    const fingerprint = modelFingerprint({ ...fields, schema: schemaOf(said) });

    return { ...said, name, route: name, origin: { ...resource.origin, fingerprint } };
}

/** The names of one source, whose models then count for the sources after it. */
function told(models: readonly ImportResource[], source: string, ground: Ground): Told {
    const { names, reused } = namesOf(models, source, ground);

    for (const model of models.filter(({ name }) => !reused.has(name))) {
        const landed = landing(model, names);

        ground.taken.set(landed.name.toLowerCase(), {
            name: landed.name,
            schema: saidByModel(schemaOf(landed)),
        });
    }

    return { names, reused };
}

/**
 * What an import brings, with its models told apart from the ones there and from each other: a
 * model its source wrote before is that one, under the name it has now; a model that says what
 * one of its name already says is not brought again; one that says something else takes another
 * name. Every schema of its source calls each by the name it lands with. The documents of one
 * import are told apart one after another, in the order they come.
 */
export function modelsToldApart(
    resources: readonly ImportResource[],
    standing: readonly ExistingResource[],
): readonly ImportResource[] {
    const models = resources.filter(({ place }) => place === 'model');

    if (models.length === 0) {
        return resources;
    }

    const ground = groundOf(models, standing);
    const sources = Map.groupBy(models, (resource) => sourceKey(resource.origin));
    const named = new Map(
        [...sources].map(([source, own]) => [source, told(own, source, ground)] as const),
    );

    return resources.flatMap((resource) => {
        const source = named.get(sourceKey(resource.origin));

        if (source === undefined) {
            return [resource];
        }

        if (resource.place !== 'model') {
            return [calling(resource, source.names)];
        }

        return source.reused.has(resource.name) ? [] : [landing(resource, source.names)];
    });
}
