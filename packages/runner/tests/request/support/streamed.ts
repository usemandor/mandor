import type { SendBody, StreamedBody } from '@mandor/transport-sync';

import { wholeOf } from '../../../src/request/joined-body.js';

/** The body, for a test that asks it to be read while it goes. */
export function streamedOf(body: SendBody | undefined): StreamedBody {
    if (body === undefined || body instanceof Uint8Array) {
        throw new Error('the body is held, not streamed');
    }

    return body;
}

/** The bytes of a body that is held, for a test that reads them. */
export function heldOf(body: SendBody | undefined): Uint8Array {
    if (!(body instanceof Uint8Array)) {
        throw new Error('the body is not held');
    }

    return body;
}

export async function concatOf(body: StreamedBody): Promise<Buffer> {
    return wholeOf(body);
}
