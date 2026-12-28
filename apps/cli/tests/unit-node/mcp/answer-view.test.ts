import type { HttpResponse, ResponseBody } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { answerView, SHOWN_BYTES } from '../../../src/mcp/answer-view.js';

/** An answer of `bytes` whose body is `body`, as the transport hands it. */
function answerOf(body: ResponseBody | null, bytes = 0): HttpResponse {
    return {
        status: 200,
        statusText: 'OK',
        httpVersion: '1.1',
        headers: [['content-type', 'image/png']],
        body,
        sizes: { transferredBytes: bytes, bodyBytes: bytes, decoded: false },
        timings: {
            dnsMs: 0,
            connectMs: 0,
            tlsMs: 0,
            firstByteMs: 0,
            totalMs: 0,
            viaProxy: false,
        },
        redirects: [],
        cookies: [],
    };
}

function text(value: string): ResponseBody {
    return { kind: 'inline', encoding: 'utf8', text: value };
}

describe('what an agent reads of an answer', () => {
    it('hands a short text whole, with its size', () => {
        expect(answerView(answerOf(text('{"ok":true}'), 11))).toEqual({
            status: 200,
            statusText: 'OK',
            headers: [['content-type', 'image/png']],
            body: { text: '{"ok":true}', bytes: 11, truncated: false },
        });
    });

    /** The mark is bytes of the body, which is saved whole; an agent would parse it as text. */
    it('reads past the byte order mark a body starts with', () => {
        expect(answerView(answerOf(text('\uFEFF{"ok":true}'), 14)).body).toEqual({
            text: '{"ok":true}',
            bytes: 14,
            truncated: false,
        });
    });

    /** A page of HTML would cost the agent more than it tells: it reads the start, and the size. */
    it('cuts a long text, and says it did', () => {
        const long = 'a'.repeat(SHOWN_BYTES + 10);

        expect(answerView(answerOf(text(long), long.length)).body).toEqual({
            text: 'a'.repeat(SHOWN_BYTES),
            bytes: SHOWN_BYTES + 10,
            truncated: true,
        });
    });

    /** The cut is of bytes, as the tool says, and never leaves half a character behind. */
    it('cuts at 32 KB of UTF-8, never inside a character', () => {
        const wide = `a${'😀'.repeat(SHOWN_BYTES / 4)}`;
        const view = answerView(answerOf(text(wide), Buffer.byteLength(wide))).body;

        expect(view).toEqual({
            text: `a${'😀'.repeat(SHOWN_BYTES / 4 - 1)}`,
            bytes: SHOWN_BYTES + 1,
            truncated: true,
        });
    });

    it('reads a body in the charset its type declares', () => {
        const data = Buffer.from('año', 'latin1').toString('base64');
        const view = answerView({
            ...answerOf({ kind: 'inline', encoding: 'base64', data }, 3),
            headers: [['content-type', 'text/plain; charset=iso-8859-1']],
        });

        expect(view.body).toEqual({ text: 'año', bytes: 3, truncated: false });
    });

    it('omits a binary body and a body too big to keep, saying what they were', () => {
        const stored = {
            kind: 'stored',
            ref: 'a'.repeat(64),
            bytes: 9,
            contentType: 'text/csv',
        } as const;
        const binary = { kind: 'inline', encoding: 'base64', data: 'AA==' } as const;

        expect(answerView(answerOf(binary, 1)).body).toEqual({
            omitted: 'binary',
            bytes: 1,
            contentType: 'image/png',
        });
        expect(answerView(answerOf(stored, 9)).body).toEqual({
            omitted: 'large',
            bytes: 9,
            contentType: 'text/csv',
        });
        expect(answerView(answerOf(null)).body).toBeNull();
    });
});
