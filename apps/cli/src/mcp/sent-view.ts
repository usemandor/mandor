import { redactAnswer, type SendEvent, type SentRequest } from '@mandor/runner';
import { z } from 'zod';

import { shownText } from './answer-view.js';

/** What left, with its body still whole: the secrets are hidden before anything is cut. */
const LEFT = z.object({
    method: z.string(),
    url: z.string(),
    headers: z.array(z.tuple([z.string(), z.string()])),
    text: z.string().nullable(),
});

/** What left the machine, or would have: a send refused before it left has nothing to show. */
export function wentOut({ sent, outcome }: SendEvent): SentRequest | undefined {
    if (outcome.ok) {
        return sent;
    }

    const { code } = outcome.error;

    return code.startsWith('request-') && code !== 'request-invalid' ? sent : undefined;
}

/** The bytes as text; null when they are no utf-8, as a file or an image. */
function textOf(bytes: Uint8Array): string | null {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return null;
    }
}

function bodyView(bytes: Uint8Array | undefined, text: string | null) {
    if (bytes === undefined || bytes.length === 0) {
        return null;
    }

    if (text === null) {
        return { omitted: 'binary', bytes: bytes.length };
    }

    const shown = shownText(text);

    return { text: shown.text, bytes: bytes.length, truncated: shown.truncated };
}

/**
 * The request as it left, as an agent reads it: every secret of the session hidden however it was
 * written, then the body cut where the body of an answer is.
 */
export function sentView({ method, url, headers, bytes }: SentRequest) {
    const text = bytes === undefined ? null : textOf(bytes);
    const { text: hidden, ...left } = LEFT.parse(redactAnswer({ method, url, headers, text }));

    return { ...left, body: bodyView(bytes, hidden) };
}
