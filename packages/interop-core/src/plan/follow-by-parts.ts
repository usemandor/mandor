import { wholeClaimOf } from '../resource/claim-parts.js';
import { connectionClaimFingerprint } from '../resource/connection-claim-fingerprint.js';
import { connectionWrittenOf } from '../resource/connection-written.js';
import { claimOfContent, type Content } from '../resource/content-parts.js';
import { keptAsYours } from '../resource/degradation.js';
import type { ExistingResource } from '../resource/existing-resource.js';
import { followedContent } from '../resource/followed-content.js';
import type { ImportResource } from '../resource/import-resource.js';
import type { PartName } from '../resource/part-names.js';
import type { ResourcePlace } from '../resource/resource-place.js';
import { fingerprintOf } from './fingerprint-of.js';
import { claimKeepingStood } from './keep-variables.js';

/** How a resource followed part by part is read: the hash of all of it, and what it says. */
type Shape = {
    whole: (name: string, fields: Content) => string;
    contentOf: (name: string, fields: Content) => Content;
};

type Followable = 'item' | 'connection';

const FOLLOWABLE: Record<Followable, Shape> = {
    item: {
        whole: (name, fields) => fingerprintOf({ name, ...fields }),
        contentOf: (name, fields) => ({ name, ...fields }),
    },
    connection: {
        whole: connectionClaimFingerprint,
        contentOf: (name, fields) => connectionWrittenOf(name, fields),
    },
};

/** A request, a message and a connection are followed part by part; the rest, as a whole. */
const SHAPES: Partial<Record<ResourcePlace, Shape>> = FOLLOWABLE;

/** The claim of what a workspace holds, read the way an import claims it. */
export function claimOfHeld(place: Followable, name: string, fields: Content): string {
    const { whole, contentOf } = FOLLOWABLE[place];

    return claimOfContent(whole(name, fields), contentOf(name, fields));
}

/**
 * The resource claiming its parts, when its mapper claimed the whole of it: one that hashed less
 * says nothing of the rest, and keeps the claim it made.
 */
export function claimedByParts(resource: ImportResource): ImportResource {
    const { place, name, fields, origin } = resource;
    const shape = SHAPES[place];

    if (shape === undefined || origin.fingerprint !== shape.whole(name, fields)) {
        return resource;
    }

    const fingerprint = claimOfContent(origin.fingerprint, shape.contentOf(name, fields));

    return { ...resource, origin: { ...origin, fingerprint } };
}

/**
 * The parts an import claimed. A claim written before they were told is that of the whole: while
 * the document says the same, what it says now are the parts it said then.
 */
function partsClaimed(claimed: string, brought: string): string | undefined {
    if (claimed.includes('=')) {
        return claimed;
    }

    return claimed === wholeClaimOf(brought) ? brought : undefined;
}

/** A connection has no kind: none on the workspace side, null on the document's. */
function isSameKind(current: ExistingResource, resource: ImportResource): boolean {
    return current.itemKind === (resource.itemKind ?? undefined);
}

/** The claims of an edit, told by parts both ways; undefined when there is none to follow. */
function claimsApart(current: ExistingResource, resource: ImportResource) {
    const held = current.fingerprint ?? '';
    const brought = resource.origin.fingerprint ?? '';
    const claimed = partsClaimed(current.origin?.fingerprint ?? '', brought);

    if (claimed === undefined || wholeClaimOf(held) === wholeClaimOf(claimed)) {
        return undefined;
    }

    const told = held.includes('=') && brought.includes('=');

    return told && isSameKind(current, resource) ? { claimed, brought } : undefined;
}

/** A resource with what a document that changed leaves of one a person edited. */
export type FollowedResource = {
    resource: ImportResource;
    takes: boolean;
    kept: PartName[];
    /** Whether the person changed something the document says, and not only added to it. */
    edited: boolean;
};

/**
 * What an update writes of a request or a connection a person edited: undefined when nobody did,
 * or when it cannot be told part by part.
 */
export function followedByParts(
    current: ExistingResource,
    resource: ImportResource,
): FollowedResource | undefined {
    const shape = SHAPES[resource.place];
    const claims = claimsApart(current, resource);

    if (shape === undefined || claims === undefined || current.fields === undefined) {
        return undefined;
    }

    const held = shape.contentOf(current.name, current.fields);
    const brought = shape.contentOf(resource.name, resource.fields);
    const { content, claim, takes, kept, edited } = followedContent(claims, held, brought);
    const { name, ...fields } = content;
    const notes = kept.length === 0 ? [] : [keptAsYours([{ parts: kept }])];

    return {
        resource: {
            ...resource,
            name: String(name),
            fields,
            origin: {
                ...resource.origin,
                fingerprint: claimKeepingStood(
                    claim,
                    { claimed: claims.claimed, held: current.fingerprint ?? '' },
                    resource.stood,
                ),
            },
            degradations: [...resource.degradations, ...notes],
        },
        takes,
        kept,
        edited,
    };
}
