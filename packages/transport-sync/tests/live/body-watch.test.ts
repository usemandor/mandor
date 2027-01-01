import { describe, expect, it, vi } from 'vitest';

import { bodyWatchOf } from '../../src/live/body-watch.js';
import type { LiveHead, LivePiece, LivePort } from '../../src/live/live-port.js';

function headOf(contentType: string, status = 200): LiveHead {
    return {
        status,
        statusText: '',
        httpVersion: '1.1',
        headers: [['Content-Type', contentType]],
        sizes: { headerBytes: 0, requestHeaderBytes: 0, requestBodyBytes: 0 },
        timings: {
            dnsMs: 0,
            connectMs: 0,
            tlsMs: 0,
            firstByteMs: 0,
            totalMs: 0,
            viaProxy: false,
        },
    };
}

function heard() {
    const pieces: LivePiece[] = [];
    const port: LivePort = {
        maxEventBytes: 64,
        open: () => ({ arrived: (piece) => pieces.push(piece), oversize: () => undefined }),
    };

    return { pieces, port };
}

function bytes(text: string): Uint8Array {
    return new TextEncoder().encode(text);
}

describe('watching the body of an event stream', () => {
    it.each(['text/event-stream', 'TEXT/Event-Stream; charset=utf-8', ' text/event-stream '])(
        'reads the events of %s as their pieces complete',
        (contentType) => {
            const { pieces, port } = heard();
            const watch = bodyWatchOf(port, () => headOf(contentType));

            watch?.(bytes('data: o'), 7);
            watch?.(bytes('ne\n\n'), 11);

            expect(pieces).toEqual([
                { transferredBytes: 7, events: [] },
                { transferredBytes: 11, events: [{ data: 'one' }] },
            ]);
        },
    );

    it.each([
        ['text/plain', 200],
        ['text/event-streams', 200],
        ['text/event-stream', 101],
    ])('opens nothing for %s with status %i', (contentType, status) => {
        const open = vi.fn();

        expect(
            bodyWatchOf({ maxEventBytes: 64, open }, () => headOf(contentType, status)),
        ).toBeUndefined();
        expect(open).not.toHaveBeenCalled();
    });

    it('never reads a head when nobody watches', () => {
        const read = vi.fn();

        expect(bodyWatchOf(undefined, read)).toBeUndefined();
        expect(read).not.toHaveBeenCalled();
    });

    it('watches nothing of a head the port turns down', () => {
        const port = { maxEventBytes: 64, open: () => undefined };

        expect(bodyWatchOf(port, () => headOf('text/event-stream'))).toBeUndefined();
    });
});
