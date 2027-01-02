import { PassThrough } from 'node:stream';

import { MqttClient } from 'mqtt';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HEARD_MS } from '../../src/client/cut-unless-hung-up.js';
import { MqttEnding } from '../../src/mqtt/mqtt-ending.js';
import { MqttError } from '../../src/mqtt/mqtt-error.js';
import { DISCONNECT, DISCONNECT_TOO_LARGE, TOO_LARGE } from '../../src/mqtt/mqtt-goodbye.js';
import { MqttLine } from '../../src/mqtt/mqtt-line.js';
import type { MqttSession } from '../../src/mqtt/mqtt-session.js';

const endings: MqttEnding[] = [];

function ending() {
    let finished = 0;
    const made = new MqttEnding(() => {
        finished += 1;
    });

    endings.push(made);

    return { made, finished: () => finished };
}

function sessionOver(version5: boolean) {
    const wire = new PassThrough();
    const written: Buffer[] = [];
    const line = new MqttLine(wire, { cap: 10, onFailure: () => undefined });
    const client = new MqttClient(() => line, { manualConnect: true });
    const session: MqttSession = { client, line, version5 };

    wire.on('data', (chunk: Buffer) => written.push(chunk));

    return { session, written };
}

afterEach(() => {
    vi.useRealTimers();

    for (const made of endings.splice(0)) {
        made.stop();
    }
});

describe('how a connection comes to its end', () => {
    it('keeps the first failure, and says none of an end that was asked for', () => {
        const { made } = ending();
        const first = new Error('first');

        made.because(first);
        made.unanswered();

        expect(made.toSay()).toBe(first);

        made.asked = true;

        expect(made.toSay()).toBeUndefined();
    });

    it('lets a socket that failed close by itself', () => {
        const { made, finished } = ending();

        made.fault(new Error('reset'), undefined);

        expect(finished()).toBe(0);
    });

    it('ends at once on bytes that cannot be read on', () => {
        const { made, finished } = ending();

        made.fault(new MqttError('foreign', 'not MQTT'), undefined);

        expect(finished()).toBe(1);
    });

    it.each([
        [true, [DISCONNECT_TOO_LARGE], 0],
        [false, [], 1],
    ])(
        'tells only an MQTT 5 broker of a packet past the cap (%s)',
        async (version5, bytes, ends) => {
            const { made, finished } = ending();
            const { session, written } = sessionOver(version5);

            made.fault(new MqttError('too-large', 'past the cap'), session);
            await new Promise((resolve) => setImmediate(resolve));

            expect(written).toEqual(bytes);
            expect(finished()).toBe(ends);
            expect(made.closure).toEqual({ code: TOO_LARGE, reason: 'past the cap' });
            session.line.destroy();
        },
    );

    /** EMQX misses a goodbye it reads together with the close of the websocket. */
    it('leaves the line whole after the goodbye, for the broker to hang up first', async () => {
        vi.useFakeTimers();

        const { made } = ending();
        const { session, written } = sessionOver(true);

        made.hangUp(session, DISCONNECT);

        await vi.advanceTimersByTimeAsync(HEARD_MS - 1);

        expect(written).toEqual([DISCONNECT]);
        expect(session.line.writableEnded).toBe(false);

        vi.advanceTimersByTime(1);

        expect(session.line.writableEnded).toBe(true);
    });

    it('asks nothing when there is no session to ask', async () => {
        vi.useFakeTimers();

        const { made, finished } = ending();

        made.check(undefined);
        await vi.advanceTimersByTimeAsync(60_000);

        expect(finished()).toBe(0);
        expect(made.toSay()).toBeUndefined();
    });
});
