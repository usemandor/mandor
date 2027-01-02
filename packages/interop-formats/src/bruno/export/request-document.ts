import { concreteAuthOf, type FormatDocument } from '@mandor/interop-core';
import { parseHttpSend, type CollectionItem, type HttpSend } from '@mandor/schema';

import { authEntryOf } from './auth-document.js';
import { bodyDocumentOf } from './body-document.js';
import { examplesDocumentOf } from './examples-document.js';
import { grpcPartOf, requestPartOf } from './request-part.js';
import { scriptBlocksOf } from './script-blocks.js';
import { settingsDocumentOf } from './settings-document.js';

/** The settings of a request as OpenCollection writes them. */
function tunedOf(request: HttpSend): FormatDocument {
    return settingsDocumentOf(request.settings);
}

/**
 * What goes beside the block of each kind: OpenCollection keeps examples only on an HTTP request,
 * and has no settings on a gRPC one.
 */
const EXTRAS_OF: Record<string, (request: HttpSend) => FormatDocument> = {
    http: (request) => ({ ...tunedOf(request), ...examplesDocumentOf(request) }),
    graphql: tunedOf,
    grpc: () => ({}),
};

function httpPartOf(request: HttpSend, body: FormatDocument | undefined): FormatDocument {
    return { ...requestPartOf(request), ...(body === undefined ? {} : { body }) };
}

/** What the block of each kind of request says of where it goes and what it sends. */
const PART_OF: Record<string, typeof httpPartOf> = {
    http: httpPartOf,
    graphql: httpPartOf,
    grpc: grpcPartOf,
};

/**
 * One request of the collection as the item Bruno lists: an HTTP request, a GraphQL one when the
 * body is a query, or a gRPC one when it is a call. A request that speaks no auth of its own inherits, which is what Bruno
 * calls `inherit`; one that stops the inheritance writes none. `seq` is where it stands among what
 * its folder holds: Bruno lists by this number. Its scripts run where Bruno runs a request's own.
 */
export function requestDocumentOf(item: CollectionItem, seq: number): FormatDocument {
    const request = parseHttpSend(item);
    const { kind, body } = bodyDocumentOf(request.body);
    const auth = concreteAuthOf(request.auth);
    const scripts = scriptBlocksOf(request.scripts);

    return {
        info: {
            name: item.name,
            type: kind,
            seq,
            ...(item.tags.length === 0 ? {} : { tags: item.tags }),
        },
        [kind]: {
            ...PART_OF[kind]?.(request, body),
            ...authEntryOf(auth),
        },
        ...(request.description === undefined ? {} : { docs: request.description }),
        ...(scripts.length === 0 ? {} : { runtime: { scripts } }),
        ...EXTRAS_OF[kind]?.(request),
    };
}
