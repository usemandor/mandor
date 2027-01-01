import type { SendableItem, SendableKind } from '@mandor/schema';

import { splitBarUrl } from './split-bar-url.js';

type Edited = (resource: string, request: SendableItem, line: string) => Partial<SendableItem>;

function split(resource: string, request: SendableItem, line: string): Partial<SendableItem> {
    return splitBarUrl(resource, line, request.query);
}

const EDITED: Readonly<Record<SendableKind, Edited>> = {
    graphql: split,
    // A gRPC address carries no query: what is typed is the address, whole.
    grpc: (_resource, _request, line) => ({ url: line }),
    request: split,
};

/** What a line typed in the url bar changes of a request of its kind. */
export function editedUrl(
    resource: string,
    request: SendableItem,
    line: string,
): Partial<SendableItem> {
    return EDITED[request.kind](resource, request, line);
}
