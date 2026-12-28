import { ownScriptsOrNothing } from '@mandor/schema';

import { levelClaimOf } from './level-claim.js';

/** What an import owns of a collection or a folder. */
type OwnedSettings = {
    description?: unknown;
    auth?: unknown;
    variables?: unknown;
    headers?: unknown;
    scripts?: unknown;
    responses?: unknown;
};

/** None and an empty list are the same level: a file with no key says there are none. */
function listed(list: unknown): unknown {
    return Array.isArray(list) && list.length === 0 ? undefined : list;
}

function ownedOf(settings: OwnedSettings) {
    return {
        description: settings.description,
        auth: settings.auth,
        variables: listed(settings.variables),
        headers: listed(settings.headers),
        scripts: ownScriptsOrNothing(settings.scripts),
        responses: listed(settings.responses),
    };
}

/**
 * What a re-import compares in `collection.yaml`: the name and every setting an import wrote
 * there, the responses told apart. `undefined` keys drop out of the hash, so a collection with
 * none of them is read back with the same hash it was written with.
 */
export function collectionFingerprint(fields: OwnedSettings & { name: string }): string {
    const { responses, ...settings } = ownedOf(fields);

    return levelClaimOf({ name: fields.name, ...settings }, responses);
}

/** The same for `folder.yaml`, without the name: a person who renames a folder edited nothing. */
export function folderFingerprint(fields: OwnedSettings): string {
    const { responses, ...settings } = ownedOf(fields);

    return levelClaimOf(settings, responses);
}
