import type { SendableBody } from './sendable-body.js';

/**
 * What a GraphQL request asks back, from the GraphQL over HTTP draft: its own media type first,
 * so a server that speaks it answers with its status codes, then plain JSON for older servers.
 */
export const GRAPHQL_RESPONSE_ACCEPT = 'application/graphql-response+json, application/json;q=0.9';

const ACCEPT_OF_BODY: Record<SendableBody['type'], string | null> = {
    graphql: GRAPHQL_RESPONSE_ACCEPT,
    grpc: null,
    json: null,
    xml: null,
    text: null,
    urlencoded: null,
    form: null,
    none: null,
    binary: null,
};

/**
 * The `Accept` a body implies when nobody wrote one: only an operation of GraphQL names one. The
 * rest leave it to the default of the send.
 */
export function bodyAccept(body: { type: SendableBody['type'] }): string | null {
    return ACCEPT_OF_BODY[body.type];
}
