import { redactSpellings, spellingsToHide } from '@mandor/vars';

import { sessionSecrets } from './session-secrets.js';
import { sessionAnswerSpellings, sessionHidingSpellings } from './session-spellings.js';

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
    return hiddenIn(message, sessionHidingSpellings());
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
    const secrets = new Set([...sessionSecrets(), ...kept]);
    const spellings = spellingsToHide([...secrets]);

    return Object.fromEntries(
        Object.entries(document).map(([name, value]) => [name, hiddenIn(value, spellings)]),
    );
}

/** The same hiding, for the file that leaves as one text. */
export function redactedText(text: string): string {
    return redactSpellings(text, sessionHidingSpellings());
}

/**
 * The hiding for what a server answered, on its way to a file others read: every secret of the
 * session, of any length and however the server wrote it back. The list is the one of this
 * moment, whatever joins the session afterwards.
 */
export function answerRedactor(): (text: string) => string {
    const spellings = sessionAnswerSpellings();

    return (text) => redactSpellings(text, spellings);
}

/**
 * The hiding of `redactMessage` for a whole answer of a server handed on —its headers, its body,
 * where it was redirected—: a server may write a secret back escaped, in base64 or in a url, so
 * every one of those spellings goes. An answer that holds none leaves as it came, uncopied.
 */
export function redactAnswer(answer: unknown): unknown {
    return hiddenIn(answer, sessionAnswerSpellings());
}

function hiddenIn(message: unknown, spellings: readonly string[]): unknown {
    if (spellings.length === 0 || !spellsAny(message, spellings)) {
        return message;
    }

    return redactAgainst(message, spellings);
}

/** Whether some text inside the message holds one of the spellings, read without a copy. */
function spellsAny(message: unknown, spellings: readonly string[]): boolean {
    if (typeof message === 'string') {
        return spellings.some((spelling) => message.includes(spelling));
    }

    if (Array.isArray(message)) {
        return message.some((entry: unknown) => spellsAny(entry, spellings));
    }

    if (typeof message === 'object' && message !== null) {
        return Object.values(message).some((value: unknown) => spellsAny(value, spellings));
    }

    return false;
}

function redactAgainst(message: unknown, spellings: readonly string[]): unknown {
    if (typeof message === 'string') {
        return redactSpellings(message, spellings);
    }

    if (Array.isArray(message)) {
        return message.map((entry: unknown) => redactAgainst(entry, spellings));
    }

    if (typeof message === 'object' && message !== null) {
        return Object.fromEntries(
            Object.entries(message).map(([name, value]: [string, unknown]) => [
                name,
                redactAgainst(value, spellings),
            ]),
        );
    }

    return message;
}
