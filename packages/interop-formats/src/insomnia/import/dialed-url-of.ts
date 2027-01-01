import type { InsomniaRequest, InsomniaWebSocket } from '../document/insomnia-tree.js';
import { outsideCode } from '../outside-code.js';

/** A `:name` segment, as Insomnia finds it in a url. */
const NAMED_SEGMENT = /\/:([^/?#:]+)/gu;

/** A value as it sits in the url; half a character, which no url holds, is replaced. */
function encoded(literal: string): string {
    return encodeURIComponent(literal.toWellFormed());
}

/**
 * The url Insomnia dials. It keeps a path parameter's value apart and sends it encoded whole; a
 * connection has no place for one, so it goes where the name was, in one pass: what a value says
 * is never taken for a name. A name with no value stays, as Insomnia sends it. A reference or a
 * tag stays as written.
 */
export function dialedUrlOf(socket: InsomniaRequest | InsomniaWebSocket): string {
    return socket.url.replace(NAMED_SEGMENT, (segment, name: string) => {
        const value = socket.pathParameters.find((row) => row.name === name)?.value ?? '';

        return value === '' ? segment : `/${outsideCode(value, encoded)}`;
    });
}
