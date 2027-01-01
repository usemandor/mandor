import { afterEach, describe, expect, it } from 'vitest';

import { RenewalError } from '../../src/client/renewal-error.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { openStream, startSseServer, type SseServer } from '../support/sse-server.js';
import { dropAll, startTokenGate, type TokenGate } from '../support/token-gate.js';
import { waitFor } from '../support/wait-for.js';

const FAST = { baseMs: 5, ceilingMs: 10, maxAttempts: 20, spread: 0 };

/*
 * The attempts of a manager (`after-attempt`) with a request that is renewed (`renewal`), against
 * servers that check what knocks.
 */

/** A promise the test settles by hand, and the signals each call of it was given. */
function heldRenewal() {
    const signals: AbortSignal[] = [];
    const answers: ((request: OpenConnectionRequest) => void)[] = [];

    function renew(signal: AbortSignal): Promise<OpenConnectionRequest> {
        signals.push(signal);

        return new Promise((resolve) => {
            answers.push(resolve);
        });
    }

    return { renew, signals, answers };
}

function statesOf({ states }: ManagerWatch): string[] {
    return states.map((push) => push.state);
}

describe('a reconnection that makes its request again', () => {
    let gate: TokenGate | undefined;
    let sse: SseServer | undefined;
    let watched: ManagerWatch | undefined;

    afterEach(async () => {
        watched?.manager.disposeAll();
        gate?.server.close();
        await sse?.close();
        gate = undefined;
        sse = undefined;
        watched = undefined;
    });

    function request(
        url: string,
        token: string,
        renew?: OpenConnectionRequest['renew'],
    ): OpenConnectionRequest {
        return {
            connectionId: 'gateway',
            transport: 'websocket',
            url,
            headers: { authorization: `Bearer ${token}` },
            ...(renew === undefined ? {} : { renew }),
        };
    }

    /** Opens a connection against the gate, drops it, and leaves its renewal unanswered. */
    async function droppedWhileRenewing() {
        const held = heldRenewal();

        gate = await startTokenGate(() => undefined);
        watched = watchManager({ reconnect: FAST });
        await watched.manager.open(request(gate.url, 'first', held.renew));
        dropAll(gate);
        await waitFor(() => {
            expect(held.signals).toHaveLength(1);
        });

        return { ...held, gate, watched };
    }

    it('dials each attempt with what the renewal answers, not with what it opened with', async () => {
        let turn = 1;

        gate = await startTokenGate(() => `token-${String(turn)}`);
        const at = watchManager({ reconnect: FAST });

        watched = at;

        const { url } = gate;

        function renew(): Promise<OpenConnectionRequest> {
            return Promise.resolve(request(url, `token-${String(turn)}`, renew));
        }

        await watched.manager.open(request(url, 'token-1', renew));

        for (turn = 2; turn <= 3; turn += 1) {
            const opens = turn;

            dropAll(gate);
            await waitFor(() => {
                expect(statesOf(at).filter((s) => s === 'open')).toHaveLength(opens);
            });
        }

        expect(gate.seen.map((headers) => headers.authorization)).toEqual([
            'Bearer token-1',
            'Bearer token-2',
            'Bearer token-3',
        ]);
    });

    it('keeps renewing after an answer that does not carry the renewal itself', async () => {
        const asked: number[] = [];

        gate = await startTokenGate(() => undefined);
        watched = watchManager({ reconnect: FAST });

        const { url } = gate;

        await watched.manager.open(
            request(url, 'first', () => {
                asked.push(asked.length);

                return Promise.resolve(request(url, `again-${String(asked.length)}`));
            }),
        );

        dropAll(gate);
        await waitFor(() => {
            expect(gate?.server.clients.size).toBe(1);
            expect(gate?.seen).toHaveLength(2);
        });
        dropAll(gate);
        await waitFor(() => {
            expect(gate?.seen).toHaveLength(3);
        });

        expect(asked).toHaveLength(2);
    });

    it('asks a stream for what is left from the last event it read', async () => {
        sse = await startSseServer((response, _request, turn) => {
            openStream(response);
            response.write(turn === 0 ? 'id: 41\nretry: 5\ndata: one\n\n' : 'data: two\n\n');
        });
        watched = watchManager({ reconnect: FAST });

        const stream: OpenConnectionRequest = {
            connectionId: 'gateway',
            transport: 'sse',
            url: sse.url,
        };

        await watched.manager.open({ ...stream, renew: () => Promise.resolve(stream) });
        await waitFor(() => {
            expect(watched?.records.some((record) => record.data === 'one')).toBe(true);
        });
        sse.responses[0]?.end();
        await waitFor(() => {
            expect(sse?.requests).toHaveLength(2);
        });

        expect(sse.requests[1]?.headers['last-event-id']).toBe('41');
    });

    it('stays as reconnecting while the renewal runs', async () => {
        const { watched: at } = await droppedWhileRenewing();

        expect(at.states.at(-1)?.state).toBe('reconnecting');
    });

    it('drops the renewal when the person closes, and dials nothing', async () => {
        const held = await droppedWhileRenewing();

        await held.watched.manager.close({ connectionId: 'gateway' });

        expect(held.signals[0]?.aborted).toBe(true);
        expect(held.watched.states.at(-1)?.state).toBe('closed');

        held.answers[0]?.(request(held.gate.url, 'late'));
        await held.watched.manager.open({ ...request(held.gate.url, 'marker'), connectionId: 'b' });

        expect(held.gate.seen.map((headers) => headers.authorization)).toEqual([
            'Bearer first',
            'Bearer marker',
        ]);
    });

    it('drops the renewal when the manager lets everything go, without a word', async () => {
        const held = await droppedWhileRenewing();
        const said = held.watched.states.length;

        held.watched.manager.disposeAll();
        held.answers[0]?.(request(held.gate.url, 'late'));
        await Promise.resolve();

        expect(held.signals[0]?.aborted).toBe(true);
        expect(held.watched.states).toHaveLength(said);
    });

    it('drops the renewal when the same connection is opened again', async () => {
        const held = await droppedWhileRenewing();

        await held.watched.manager.open(request(held.gate.url, 'second'));
        held.answers[0]?.(request(held.gate.url, 'late'));

        expect(held.signals[0]?.aborted).toBe(true);
        expect(held.gate.seen.map((headers) => headers.authorization)).toEqual([
            'Bearer first',
            'Bearer second',
        ]);
    });

    it('cuts the renewal under way to start another when asked to retry now', async () => {
        const held = await droppedWhileRenewing();

        await held.watched.manager.retryNow({ connectionId: 'gateway' });

        await waitFor(() => {
            expect(held.signals).toHaveLength(2);
        });
        expect(held.signals[0]?.aborted).toBe(true);

        held.answers[0]?.(request(held.gate.url, 'stale'));
        held.answers[1]?.(request(held.gate.url, 'fresh'));
        await waitFor(() => {
            expect(held.watched.states.at(-1)?.state).toBe('open');
        });

        expect(held.gate.seen.map((headers) => headers.authorization)).toEqual([
            'Bearer first',
            'Bearer fresh',
        ]);
    });

    it('counts a renewal that fails as a try, with its reason and its words', async () => {
        gate = await startTokenGate(() => undefined);
        watched = watchManager({ reconnect: { ...FAST, maxAttempts: 2 } });

        await watched.manager.open(
            request(gate.url, 'first', () =>
                Promise.reject(new RenewalError('auth', 'invalid_grant')),
            ),
        );
        dropAll(gate);
        await waitFor(() => {
            expect(watched?.states.at(-1)?.state).toBe('error');
        });

        expect(watched.states.slice(2)).toMatchObject([
            { state: 'closed' },
            { state: 'reconnecting', attempt: 1 },
            { state: 'reconnecting', attempt: 2, reason: 'auth', answer: 'invalid_grant' },
            { state: 'error', exhausted: true, reason: 'auth', answer: 'invalid_grant' },
        ]);
        expect(gate.seen).toHaveLength(1);
    });

    it('gives up on a renewal that takes longer than a handshake may', async () => {
        const held = heldRenewal();

        gate = await startTokenGate(() => undefined);
        watched = watchManager({ reconnect: { ...FAST, maxAttempts: 2 } });
        await watched.manager.open({
            ...request(gate.url, 'first', held.renew),
            handshakeTimeoutMs: 250,
        });
        dropAll(gate);
        await waitFor(() => {
            expect(watched?.states.at(-1)?.state).toBe('error');
        });

        expect(watched.states.at(-1)).toMatchObject({ exhausted: true, reason: 'timeout' });
        expect(held.signals.map((signal) => signal.aborted)).toEqual([true, true]);
    });

    it('counts a renewed request that cannot even be dialed as a try', async () => {
        gate = await startTokenGate(() => undefined);
        watched = watchManager({ reconnect: { ...FAST, maxAttempts: 1 } });

        const { url } = gate;

        await watched.manager.open(
            request(url, 'first', () =>
                Promise.resolve({ ...request(url, 'next'), headers: { 'x-trace': 'a\nb' } }),
            ),
        );
        dropAll(gate);
        await waitFor(() => {
            expect(watched?.states.at(-1)).toMatchObject({ state: 'error', exhausted: true });
        });

        expect(gate.seen).toHaveLength(1);
    });
});
