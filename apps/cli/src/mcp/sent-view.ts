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
    // What came back says the request went, whatever the send failed on.
    if (outcome.ok || outcome.response !== undefined) {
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

function bodyView({ total, held }: Held, text: string | null) {
    if (total === 0) {
        return null;
    }

    if (text === null) {
        return { omitted: 'binary', bytes: total };
    }

    const shown = shownText(text);

    return { text: shown.text, bytes: total, truncated: shown.truncated || total > held };
}

/** How many bytes left, and how many of them are held to be shown. */
type Held = { total: number; held: number };

/**
 * The request as it left, as an agent reads it: every secret of the session hidden however it was
 * written, then the body cut where the body of an answer is.
 */
export function sentView({ method, url, headers, bytes: body }: SentRequest) {
    // Of a streamed body the agent reads what was typed, never its files.
    const bytes = body instanceof Uint8Array ? body : body?.outline;
    const text = bytes === undefined ? null : textOf(bytes);
    const { text: hidden, ...left } = LEFT.parse(redactAnswer({ method, url, headers, text }));

    const sizes = { total: body?.byteLength ?? 0, held: bytes?.byteLength ?? 0 };

    return { ...left, body: bodyView(sizes, hidden) };
}
