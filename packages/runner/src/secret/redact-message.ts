import { spellingsToHide } from '@mandor/vars';

import { hideSpellings, spellsText } from './hide-spellings.js';
import { sessionAnswerIndex, sessionHidingIndex } from './session-spellings.js';
import { createSpellingIndex, type Reach, type SpellingIndex } from './spelling-index.js';

/**
 * Hides every secret value inside a message, however deep it sits. The message on its way out
 * is a tree of unknown shape —a frame, a batch of activity, the answer of a channel—, so the
 * whole tree is walked instead of naming the fields that might carry a token.
 *
 * It takes the values from the session and not from its caller: an edge cannot be talked into
 * redacting against an empty list. A message that spells no secret leaves as it came: every
 * answer and every push of the window goes through here, and once the session held one secret
 * each of them was copied whole — a tree of 20 000 items, 40 ms and as many megabytes per answer
 * to hide nothing. It is read first, without copying, and copied only when something must go.
 */
export function redactMessage(message: unknown): unknown {
    return hiddenFrom(message, sessionHidingIndex());
}

/**
 * The same hiding, for a document of a format while it is still data: an object in, an object
 * with the same keys out, so the format can still write it as its text. `kept` are the values the
 * machine keeps beside those of the session: a document leaves for good, so what no send used
 * today is hidden too.
 */
export function redactedDocument(
    document: Record<string, unknown>,
    kept: readonly string[],
): Record<string, unknown> {
    const beside = createSpellingIndex();

    for (const spelling of spellingsToHide(kept)) {
        beside.add(spelling);
    }

    const reach = either(sessionHidingIndex().reach(), beside.reach());

    return Object.fromEntries(
        Object.entries(document).map(([name, value]) => [name, hiddenIn(value, reach)]),
    );
}

/** The same hiding, for the file that leaves as one text. */
export function redactedText(text: string): string {
    return hideSpellings(sessionHidingIndex().reach(), text);
}

/**
 * The hiding for what a server answered, on its way to a file others read: every secret of the
 * session, of any length and however the server wrote it back. The list is the one of this
 * moment, whatever joins the session afterwards.
 */
export function answerRedactor(): (text: string) => string {
    const reach = sessionAnswerIndex().reach();

    return (text) => hideSpellings(reach, text);
}

/**
 * The hiding of `redactMessage` for a whole answer of a server handed on —its headers, its body,
 * where it was redirected—: a server may write a secret back escaped, in base64 or in a url, so
 * every one of those spellings goes. An answer that holds none leaves as it came, uncopied.
 */
export function redactAnswer(answer: unknown): unknown {
    return hiddenFrom(answer, sessionAnswerIndex());
}

/** With nothing held, no message is even read. */
function hiddenFrom(message: unknown, index: SpellingIndex): unknown {
    return index.size === 0 ? message : hiddenIn(message, index.reach());
}

function either(one: Reach, other: Reach): Reach {
    return {
        longest: (text, from) => Math.max(one.longest(text, from), other.longest(text, from)),
        few:
            one.few === undefined || other.few === undefined
                ? undefined
                : [...one.few, ...other.few],
    };
}

function hiddenIn(message: unknown, reach: Reach): unknown {
    return spellsAny(message, reach) ? redactAgainst(message, reach) : message;
}

/** Whether some text inside the message holds one of the spellings, read without a copy. */
function spellsAny(message: unknown, reach: Reach): boolean {
    if (typeof message === 'string') {
        return spellsText(reach, message);
    }

    if (Array.isArray(message)) {
        return message.some((entry: unknown) => spellsAny(entry, reach));
    }

    if (typeof message === 'object' && message !== null) {
        return (
            encodedIn(message).some(([, data]) => spellsText(reach, textOfBytes(data))) ||
            Object.values(message).some((value: unknown) => spellsAny(value, reach))
        );
    }

    return false;
}

function redactAgainst(message: unknown, reach: Reach): unknown {
    if (typeof message === 'string') {
        return hideSpellings(reach, message);
    }

    if (Array.isArray(message)) {
        return message.map((entry: unknown) => redactAgainst(entry, reach));
    }

    if (typeof message === 'object' && message !== null) {
        return Object.fromEntries([
            ...Object.entries(message).map(([name, value]: [string, unknown]) => [
                name,
                redactAgainst(value, reach),
            ]),
            ...encodedIn(message).flatMap(([name, data]) => hiddenBytes(name, data, reach)),
        ]);
    }

    return message;
}

/** Where a record may carry base64, of whatever the message is made. */
type Encoded = { binary?: unknown; data?: unknown; correlationData?: unknown };

/**
 * What the activity records in base64: the bytes of a frame that is no text, and the correlation
 * data that travels beside an MQTT message.
 */
function encodedIn(message: Encoded): [name: string, data: string][] {
    const { binary, data, correlationData } = message;
    const encoded: [string, string][] = [];

    if (binary === true && typeof data === 'string') {
        encoded.push(['data', data]);
    }

    if (typeof correlationData === 'string') {
        encoded.push(['correlationData', correlationData]);
    }

    return encoded;
}

/** No spelling of a value lines up with base64, so the bytes are read decoded. */
function textOfBytes(data: string): string {
    return Buffer.from(data, 'base64').toString('utf8');
}

/** The bytes again with what they spell hidden; none when they spell nothing. */
function hiddenBytes(name: string, data: string, reach: Reach): [string, string][] {
    const text = textOfBytes(data);

    return spellsText(reach, text)
        ? [[name, Buffer.from(hideSpellings(reach, text)).toString('base64')]]
        : [];
}
