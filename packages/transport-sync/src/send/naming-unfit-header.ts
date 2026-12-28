import { SyncSendError } from './sync-send-error.js';

/** What HTTP calls a token: the characters of a header name. */
const NOT_OF_A_NAME = /[^!#$%&'*+\-.^_`|~0-9A-Za-z]/u;

/** A character a header value cannot carry: a control, or one past the Latin alphabet. */
const NOT_OF_A_VALUE = /[^\t\u0020-\u007e\u0080-\u00ff]/u;

/** A character that shows nothing when printed, said by its number alone. */
const UNSEEN = /[\p{C}\p{Z}]/u;

/** A character as it is read, with its number: two that look alike are told apart. */
function said(character: string): string {
    const point = character.codePointAt(0) ?? 0;
    const number = `U+${point.toString(16).toUpperCase().padStart(4, '0')}`;

    if (UNSEEN.test(character)) {
        return number;
    }

    return `"${character}" (${number})`;
}

/** The first header that holds a character it cannot, and which; never the rest of its value. */
function unfitOf(headers: readonly (readonly [string, string])[]): string | null {
    for (const [name, value] of headers) {
        const inName = NOT_OF_A_NAME.exec(name)?.[0];
        const inValue = NOT_OF_A_VALUE.exec(value)?.[0];

        if (inName !== undefined) {
            return `header name ${JSON.stringify(name)} holds ${said(inName)}`;
        }

        if (inValue !== undefined) {
            return `header ${name} holds ${said(inValue)}`;
        }
    }

    return null;
}

/**
 * The error of a request HTTP would not write, naming the header and the character: undici says
 * the header and not what is wrong with it. Any other error leaves as it came.
 */
export function namingUnfitHeader(
    failed: SyncSendError,
    headers: readonly (readonly [string, string])[],
): SyncSendError {
    const unfit = unfitOf(headers);
    const explained = failed.reason === 'invalid' && unfit !== null;

    if (!explained) {
        return failed;
    }

    return new SyncSendError(failed.reason, `${unfit}, which HTTP does not carry`);
}
