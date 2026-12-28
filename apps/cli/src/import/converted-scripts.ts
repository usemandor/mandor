import {
    collectionFingerprint,
    fingerprintOf,
    type ImportResource,
    type ResourcePlace,
} from '@mandor/interop-core';
import { translateScript } from '@mandor/script';
import { listEnvironments, readGlobals } from '@mandor/store-fs';
import { z } from 'zod';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';

type Fields = Record<string, unknown>;

type Hash = (name: string, fields: Fields) => string;

const nodeHash: Hash = (name, fields) => fingerprintOf({ name, ...fields });

/**
 * How each place a script of another app lands in is hashed, as its mapper does it: what the
 * next import finds on disk is then what this one says it wrote.
 */
const HASHES: Partial<Record<ResourcePlace, Hash>> = {
    collection: (name, fields) => collectionFingerprint({ ...fields, name }),
    folder: nodeHash,
    item: nodeHash,
};

const scriptsSchema = z.record(z.string(), z.looseObject({ source: z.string() }));

const variablesSchema = z
    .array(z.looseObject({ name: z.string(), secret: z.boolean().optional() }))
    .catch([]);

function converted(resource: ImportResource, secrets: ReadonlySet<string>): ImportResource {
    const hash = HASHES[resource.place];
    const scripts = scriptsSchema.safeParse(resource.fields['scripts']);

    if (hash === undefined || resource.origin.kind === 'mandor' || !scripts.success) {
        return resource;
    }

    const written = Object.entries(scripts.data).map(([moment, entry]) => [
        moment,
        { ...entry, source: translateScript(entry.source, undefined, secrets).text },
    ]);
    const fields = { ...resource.fields, scripts: Object.fromEntries(written) as Fields };
    const fingerprint = hash(resource.name, fields);

    return { ...resource, fields, origin: { ...resource.origin, fingerprint } };
}

/** The variables marked secret that a script could sign with: the document's and the standing. */
async function secretNames(
    { repo, workspace }: FoundWorkspace,
    resources: readonly ImportResource[],
): Promise<ReadonlySet<string>> {
    const globals = await readGlobals(repo.root);
    const { environments } = await listEnvironments(repo.root, workspace.id);
    const variables = [
        ...globals.variables,
        ...environments.flatMap((environment) => environment.variables),
        ...resources.flatMap(({ fields }) => variablesSchema.parse(fields['variables'])),
    ];

    return new Set(variables.filter(({ secret }) => secret === true).map(({ name }) => name));
}

/** The resources with their scripts written in `mandor.`, as the bulb of the editor does it. */
export async function withConvertedScripts(
    found: FoundWorkspace,
    resources: readonly ImportResource[],
): Promise<ImportResource[]> {
    const secrets = await secretNames(found, resources);

    return resources.map((resource) => converted(resource, secrets));
}
