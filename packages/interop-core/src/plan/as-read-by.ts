import { connectionClaimFingerprint } from '../resource/connection-claim-fingerprint.js';
import { connectionWrittenOf } from '../resource/connection-written.js';
import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';

type Said = Pick<ImportResource, 'name' | 'fields'>;

/** The parts a document says of a connection, which are all an update of it writes. */
function partsOf({ name, fields }: Said): ReadonlySet<string> {
    const parts = Object.entries(connectionWrittenOf(name, fields));

    return new Set(parts.filter(([, value]) => value !== undefined).map(([part]) => part));
}

/** The fingerprint of a connection that stands, by the parts a document says of it alone. */
export function connectionReadBy(said: Said, standing: Readonly<Record<string, unknown>>): string {
    const parts = partsOf(said);
    const read = Object.entries(standing).filter(([part]) => parts.has(part));

    return connectionClaimFingerprint(said.name, Object.fromEntries(read));
}

/**
 * What stands, as an update of this resource finds it. A person adds to a connection what its
 * document never says, an auth, a note or an environment, and the update leaves that where it is:
 * it is no edit that keeps the update out. One that reads whole as it was written has no edit at
 * all, and is left so: a document that says less than it did is not a person's doing.
 */
export function asReadBy(current: ExistingResource, resource: ImportResource): ExistingResource {
    const { place, fields, fingerprint, origin } = current;

    if (place !== 'connection' || fields === undefined || fingerprint === origin?.fingerprint) {
        return current;
    }

    return { ...current, fingerprint: connectionReadBy(resource, fields) };
}
