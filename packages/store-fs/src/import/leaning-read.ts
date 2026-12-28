import {
    sourceKey,
    type ImportResource,
    type InteropRead,
    type InteropScope,
    type ResourcePlace,
} from '@mandor/interop-core';

import { existingResourcesOf } from './import-existing.js';

/** What a workspace holds above its requests, for them to lean on. */
const ABOVE: ReadonlySet<ResourcePlace> = new Set(['environment', 'workspace']);

/** The read a plan takes, and how far it reaches. */
export type TakenRead = { read: InteropRead; scope: InteropScope };

/** Where the document goes, and whether it goes in as something else than it is. */
type Going = {
    scope: InteropScope;
    workspaceId?: string | undefined;
    /** Asked for as a copy: a source of its own, which nothing that stands was written by. */
    as?: ((resources: readonly ImportResource[]) => readonly ImportResource[]) | undefined;
};

/**
 * A collection goes beside what a person already has, so its requests carry the address and the
 * auth themselves. Unless this same document wrote the environment or the workspace file that
 * stands there: what it wrote leans on them, so it comes in again as the whole it was.
 */
export async function readTaken(
    root: string,
    read: InteropRead,
    { scope, workspaceId, as }: Going,
): Promise<TakenRead> {
    const asked = { read, scope };
    const { leaning } = read;

    if (leaning === undefined || workspaceId === undefined || as !== undefined) {
        return asked;
    }

    const sources = new Set(leaning.map(({ origin }) => sourceKey(origin)));
    const above = await existingResourcesOf(root, workspaceId, { places: ABOVE });
    const leans = above.some(
        ({ origin }) => origin !== undefined && sources.has(sourceKey(origin)),
    );

    return leans ? { read: { name: read.name, resources: leaning }, scope: 'workspace' } : asked;
}
