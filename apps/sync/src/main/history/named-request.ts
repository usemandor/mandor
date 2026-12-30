import { encodingOf, hiddenBody, type NamedSecret, type SentRequest } from '@mandor/runner';
import { bodyTextOf } from '@mandor/schema';

import { namedHeader, secretNamer, type Namer } from './secret-namer.js';

/**
 * The body with its secrets named, searched in the text it reads as. One read while it went out,
 * or with no text in it, stays as it left.
 */
function namedBytes(sent: SentRequest, named: Namer): Pick<SentRequest, 'bytes' | 'headers'> {
    const { bytes, headers } = sent;

    if (!(bytes instanceof Uint8Array)) {
        return { bytes, headers };
    }

    const body = { kind: 'inline', ...encodingOf(bytes) } as const;
    const written = hiddenBody({ body, headers }, named);
    const text = written.body === body ? undefined : bodyTextOf(written);

    return text === undefined
        ? { bytes, headers }
        : { bytes: new TextEncoder().encode(text), headers: written.headers };
}

/** The request as it left, saying the name of a variable where it carried one of its secrets. */
export function namedRequest(sent: SentRequest, secrets: readonly NamedSecret[]): SentRequest {
    if (secrets.length === 0) {
        return sent;
    }

    const named = secretNamer(secrets);
    const body = namedBytes(sent, named);

    return {
        ...sent,
        url: named(sent.url),
        headers: body.headers.map((header) => namedHeader(header, named)),
        bytes: body.bytes,
    };
}
