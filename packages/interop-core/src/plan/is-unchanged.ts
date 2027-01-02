import type { ItemOrigin } from '@mandor/schema';

import { wholeClaimOf } from '../resource/claim-parts.js';
import { collectionFingerprint } from '../resource/collection-fingerprint.js';
import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import type { ResourcePlace } from '../resource/resource-place.js';
import { claimOfHeld } from './follow-by-parts.js';

type Comparison = (current: ExistingResource, resource: ImportResource) => boolean;

/** The claim the workspace keeps is the one the import brings: same source, same key, same hash. */
function sameClaim(claim: ItemOrigin | undefined, origin: ItemOrigin): boolean {
    return (
        claim?.kind === origin.kind &&
        claim.sourceId === origin.sourceId &&
        claim.key === origin.key &&
        wholeClaimOf(claim.fingerprint ?? '') === wholeClaimOf(origin.fingerprint ?? '')
    );
}

/**
 * The workspace holds the claim of this import on the resource, and what the resource reads now
 * is the hash the import brings. Both together: the claim alone is what it held when it was
 * written, and says nothing of what a person did since; the read alone could be a person's edit
 * that happens to match.
 */
function claimedAsWritten(current: ExistingResource, resource: ImportResource): boolean {
    const { fingerprint } = resource.origin;

    return (
        fingerprint !== undefined &&
        wholeClaimOf(current.fingerprint ?? '') === wholeClaimOf(fingerprint) &&
        sameClaim(current.origin, resource.origin)
    );
}

/**
 * An item also needs its kind to be the one that would be written, and its mapper to have hashed
 * every field it writes: a hash that covers less says nothing of the rest, so it cannot say that
 * nothing changed.
 */
function itemAsWritten(current: ExistingResource, resource: ImportResource): boolean {
    const hashed = claimOfHeld('item', resource.name, resource.fields);

    return (
        current.itemKind === resource.itemKind &&
        wholeClaimOf(resource.origin.fingerprint ?? '') === wholeClaimOf(hashed) &&
        claimedAsWritten(current, resource)
    );
}

/**
 * A folder keeps no claim to drift from: its file holds a name and the settings an import writes
 * there, read as one hash and compared to the one this import would write. A file that already
 * holds exactly that needs no write, whoever wrote it.
 */
function folderAsWritten(current: ExistingResource, resource: ImportResource): boolean {
    return (
        current.fingerprint !== undefined &&
        current.fingerprint === collectionFingerprint({ ...resource.fields, name: resource.name })
    );
}

/** What a read of the workspace cannot tell whole: it is written again. */
function notComparable(): boolean {
    return false;
}

/**
 * How each place tells that the workspace already holds what an import would write. A note
 * carries no claim, and globals are merged into what is there: neither can be read back whole,
 * so neither is ever told unchanged.
 */
const COMPARISONS: Record<ResourcePlace, Comparison> = {
    collection: claimedAsWritten,
    connection: claimedAsWritten,
    doc: notComparable,
    environment: claimedAsWritten,
    folder: folderAsWritten,
    globals: notComparable,
    'graphql-schema': claimedAsWritten,
    'grpc-definition': claimedAsWritten,
    item: itemAsWritten,
    model: claimedAsWritten,
    response: claimedAsWritten,
    workspace: claimedAsWritten,
};

/**
 * Whether writing this resource over what the workspace holds would change nothing: an update the
 * plan makes of it is real only when this is false. When in doubt it says false, so a resource is
 * written again before it is ever left unwritten by mistake.
 */
export function isUnchanged(current: ExistingResource, resource: ImportResource): boolean {
    return COMPARISONS[resource.place](current, resource);
}
