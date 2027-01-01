import type { SendableBody } from './sendable-body.js';

const TYPE_OF_BODY = {
    json: 'application/json',
    graphql: 'application/json',
    // gRPC names its own content type on the wire: nothing of the request says it.
    grpc: null,
    xml: 'application/xml',
    text: 'text/plain; charset=utf-8',
    urlencoded: 'application/x-www-form-urlencoded',
    // The send keeps the one `Response(form)` makes, with its `boundary`.
    form: 'multipart/form-data',
    none: null,
    binary: null,
} as const satisfies Record<SendableBody['type'], string | null>;

/**
 * The content type a body implies when the user wrote none: the one whoever sends lays down
 * beside the bytes, and the table of headers reads before then. `none` and `binary` imply
 * none at all — the wire carries no content type the user did not write.
 */
export function bodyContentType<T extends SendableBody['type']>(body: {
    type: T;
}): (typeof TYPE_OF_BODY)[T] {
    return TYPE_OF_BODY[body.type];
}
