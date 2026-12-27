import { describe, expect, it } from 'vitest';

import { AuthTokenError } from '../../../src/auth/auth-token-error.js';
import { inFlight } from '../../../src/auth/oauth/in-flight.js';
import type { StoredToken } from '../../../src/auth/oauth/stored-token.js';

function token(accessToken: string): StoredToken {
    return { accessToken, expiresAt: 0 };
}

/** A flow that answers only when the test says so. */
function gated(): { start: () => Promise<StoredToken>; finish: (value: StoredToken) => void } {
    let finish: (value: StoredToken) => void = () => undefined;

    return {
        start: () =>
            new Promise<StoredToken>((resolve) => {
                finish = resolve;
            }),
        finish: (value) => {
            finish(value);
        },
    };
}

/** A flow that ends as cancelled when `signal` aborts, as a token request does. */
function cutBy(signal: AbortSignal): () => Promise<StoredToken> {
    return () =>
        new Promise<StoredToken>((_resolve, reject) => {
            signal.addEventListener('abort', () => {
                reject(new AuthTokenError('auth-cancelled', 'the request was aborted'));
            });
        });
}

describe('inFlight', () => {
    it('lets a second caller of the same key wait for the flow already running', async () => {
        let runs = 0;
        const flow = gated();

        function make(): Promise<StoredToken> {
            runs += 1;

            return flow.start();
        }

        const first = inFlight('same', undefined, make);
        const second = inFlight('same', undefined, make);

        flow.finish(token('token'));

        expect(await first).toEqual(token('token'));
        expect(await second).toEqual(token('token'));
        expect(runs).toBe(1);
    });

    it('does not mix two keys', async () => {
        const [one, two] = await Promise.all([
            inFlight('one', undefined, () => Promise.resolve(token('one'))),
            inFlight('two', undefined, () => Promise.resolve(token('two'))),
        ]);

        expect([one.accessToken, two.accessToken]).toEqual(['one', 'two']);
    });

    it('forgets the flow when it ends, ok or not, so the next call starts a new one', async () => {
        await expect(
            inFlight('k', undefined, () => Promise.reject(new Error('boom'))),
        ).rejects.toThrow('boom');

        expect(await inFlight('k', undefined, () => Promise.resolve(token('again')))).toEqual(
            token('again'),
        );
    });

    /** Two sends wait for one token: stopping one of them stops only that one. */
    it('stops a caller that waits at its own signal, and the flow goes on for the one that started it', async () => {
        const flow = gated();
        const waiting = new AbortController();
        const first = inFlight('own', undefined, flow.start);
        const second = inFlight('own', waiting.signal, () => Promise.resolve(token('never')));

        waiting.abort();

        await expect(second).rejects.toMatchObject({ code: 'auth-cancelled' });
        flow.finish(token('first'));
        expect(await first).toEqual(token('first'));
    });

    it('refuses at once a caller already stopped, while the flow goes on', async () => {
        const flow = gated();
        const first = inFlight('stopped', undefined, flow.start);

        await expect(
            inFlight('stopped', AbortSignal.abort(), () => Promise.resolve(token('never'))),
        ).rejects.toMatchObject({ code: 'auth-cancelled' });
        flow.finish(token('first'));
        expect(await first).toEqual(token('first'));
    });

    it('starts its own flow for a caller that waited on one its starter stopped', async () => {
        const starter = new AbortController();
        let runs = 0;
        const first = inFlight('cut', starter.signal, cutBy(starter.signal));
        const second = inFlight('cut', undefined, () => {
            runs += 1;

            return Promise.resolve(token('second'));
        });

        starter.abort();

        await expect(first).rejects.toMatchObject({ code: 'auth-cancelled' });
        expect(await second).toEqual(token('second'));
        expect(runs).toBe(1);
    });

    /** A person who closed the sign-in answered for everyone waiting: no second browser opens. */
    it('hands the refusal of the flow to every caller that waited on it', async () => {
        let runs = 0;
        const refused = new AuthTokenError('auth-cancelled', 'the authorization was not completed');
        const first = inFlight('refused', undefined, () => Promise.reject(refused));
        const second = inFlight('refused', undefined, () => {
            runs += 1;

            return Promise.resolve(token('second'));
        });

        await expect(first).rejects.toBe(refused);
        await expect(second).rejects.toBe(refused);
        expect(runs).toBe(0);
    });
});

describe('inFlight, told to start over', () => {
    /** The person asked again: the browser of the first attempt is no longer the one they use. */
    it('cuts the flow running and hands its waiters the answer of the new one', async () => {
        let runs = 0;
        const first = inFlight('over', undefined, (cut) => cutBy(cut)());
        const waiting = inFlight('over', undefined, () => Promise.resolve(token('never')));
        const second = inFlight(
            'over',
            undefined,
            () => {
                runs += 1;

                return Promise.resolve(token('second'));
            },
            true,
        );

        expect(await second).toEqual(token('second'));
        expect(await first).toEqual(token('second'));
        expect(await waiting).toEqual(token('second'));
        expect(runs).toBe(1);
    });

    it('keeps the new flow as the one to wait for when the cut one ends', async () => {
        const next = gated();
        let runs = 0;
        const first = inFlight('kept', undefined, (cut) => cutBy(cut)());
        const second = inFlight('kept', undefined, next.start, true);

        await Promise.resolve();

        const third = inFlight('kept', undefined, () => {
            runs += 1;

            return Promise.resolve(token('third'));
        });

        next.finish(token('second'));

        expect(await Promise.all([first, second, third])).toEqual([
            token('second'),
            token('second'),
            token('second'),
        ]);
        expect(runs).toBe(0);
    });
});
