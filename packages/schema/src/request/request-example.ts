import type { ResponseCookie } from '../response/http-response.js';
import type { ResponseHeader } from '../response/response-header.js';
import type { AuthConfig } from '../auth/auth-config.js';
import type { GraphqlBlock } from '../graphql/graphql-block.js';
import type { GrpcBlock } from '../grpc/grpc-block.js';
import type { RequestBody } from './request-body.js';
import type { RequestLine } from './request-line.js';
import type { RequestSettingsOverrides } from './request-settings.js';

/**
 * What an example changes of the request it hangs from. Only the fields whose value differs from
 * the parent are written; the rest is the parent's at the moment of reading. Name, method and
 * url are never here: they are edited in the request.
 */
export type RequestExampleOverrides<B = RequestBody> = {
    query?: RequestLine[] | undefined;
    headers?: RequestLine[] | undefined;
    pathParams?: RequestLine[] | undefined;
    body?: B | undefined;
    /** The query and variables of an example of a GraphQL request, which has no body of its own. */
    graphql?: GraphqlBlock | undefined;
    /** The call of an example of a gRPC request. */
    grpc?: GrpcBlock | undefined;
    auth?: AuthConfig | undefined;
    settings?: RequestSettingsOverrides | undefined;
    description?: string | undefined;
};

/**
 * A response somebody expects: the status, the type and the body as written, the headers and
 * cookies when they are known, and the shape every answer like it must keep. A workspace shares
 * one by its name, as it shares a model.
 */
export type ResponseExample = {
    name: string;
    status: string;
    contentType: string;
    body: string;
    /** What this answer is, in words. */
    description?: string | undefined;
    /** What every answer of this status is, when one text says it for all of them. */
    responseDescription?: string | undefined;
    headers?: ResponseHeader[] | undefined;
    cookies?: ResponseCookie[] | undefined;
    /** The JSON Schema of the answer, as text. Absent until somebody writes one. */
    schema?: string | undefined;
};

/**
 * The response a request is expected to answer with, and what its request changes to get it: the
 * overrides of the request that provoke it. Two examples of one status may answer to different
 * shapes: the params they send tell them apart.
 */
export type RequestExample<B = RequestBody> = ResponseExample & {
    request?: RequestExampleOverrides<B> | undefined;
    /** The shared response that answers it, told by its name; absent, the answer is its own. */
    $ref?: string | undefined;
};
