import { UnsendableValueError } from './unsendable-value-error.js';

/** What HTTP calls a token: the characters of a header name and of a subprotocol. */
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/u;

/** A character a header value cannot carry: a control, or one past the Latin alphabet. */
const UNFIT = /[^\t\u0020-\u007e\u0080-\u00ff]/u;

/** Whether every character of the value can travel in a header. */
export function fitsHeaderValue(value: string): boolean {
    return !UNFIT.test(value);
}

/**
 * Refuses what the libraries would refuse, naming it: theirs is a message with no subprotocol
 * in it. A header is named with the character that does not fit, never with its value.
 */
export function assertSendable(
    headers: Record<string, string> | undefined,
    subprotocols: readonly string[] = [],
): void {
    const unfit = subprotocols.find((each) => !TOKEN.test(each));

    if (unfit !== undefined) {
        throw new UnsendableValueError('subprotocol', JSON.stringify(unfit));
    }

    for (const [name, value] of Object.entries(headers ?? {})) {
        assertHeader(name, value);
    }
}

function assertHeader(name: string, value: string): void {
    if (!TOKEN.test(name)) {
        throw new UnsendableValueError('header', JSON.stringify(name));
    }

    const unfit = UNFIT.exec(value)?.[0];

    if (unfit !== undefined) {
        throw new UnsendableValueError('header', `${name}: ${JSON.stringify(unfit)}`);
    }
}
