import {
    GRPC_REQUEST_ITEM_KIND,
    type GrpcurlRequest,
    type SendableItem,
    type SendableOf,
} from '@mandor/schema';

import { grpcBlockOf } from './grpc-block-of.js';
import { shownPathRows } from './path-rows.js';

/**
 * What a pasted grpcurl does to a request: the server, the metadata and the call are the
 * command's. What it does not say stays, as with a curl: the definition and the other settings of
 * the call, the auth, and everything that is about the request and not about the send.
 */
export function applyGrpcurl(current: SendableItem, said: GrpcurlRequest): SendableOf<'grpc'> {
    return {
        kind: GRPC_REQUEST_ITEM_KIND,
        name: current.name,
        url: said.url,
        query: [],
        headers: said.headers,
        pathParams: shownPathRows(said.url, []),
        grpc: { ...grpcBlockOf(current), ...said.grpc },
        examples: current.examples,
        settings: { ...current.settings, ...said.settings },
        description: current.description,
        auth: current.auth,
        scripts: current.scripts,
    };
}
