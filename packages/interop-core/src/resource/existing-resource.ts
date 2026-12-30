import type { ItemOrigin } from '@mandor/schema';

import type { ResourcePlace } from './resource-place.js';

/** What the workspace holds today, as a plan needs to see it: where it is, what it is called, who wrote it. */
export type ExistingResource = {
    place: ResourcePlace;
    /**
     * The connection id, or the collection path without extension. Identity inside the workspace, and
     * the only thing a plan compares: two resources are the same one when this matches.
     */
    route: string;
    name: string;
    /** Absent means a person wrote it, and that is exactly what turns an import into a conflict. */
    origin?: ItemOrigin | undefined;
    /**
     * The fingerprint of what the item reads now, next to the fingerprint the import stored when
     * it wrote it. The two disagreeing is what says a person edited the item after the import,
     * and it is why an update can start out of the import instead of over somebody's work. The
     * same reading against what the import would write now is what says an update changes
     * nothing. A folder keeps no claim to drift from: its fingerprint hashes the name and the
     * settings its file holds, for that second reading alone.
     */
    fingerprint?: string | undefined;
    /**
     * The kind an item is stored as. The fingerprint leaves it out, and writing an item writes its
     * kind, so an update tells nothing is left to write only when the kind is the same too.
     */
    itemKind?: string | undefined;
    /**
     * What the file of an environment or a connection says, for the comparisons that go part by
     * part: whether it already holds everything another one brings, and whether a person changed
     * what the document says of it or only added to it. Of a model, its schema, by which an
     * arriving one is told apart from it.
     */
    fields?: Readonly<Record<string, unknown>> | undefined;
};
