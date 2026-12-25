import { fileURLToPath } from 'node:url';
import type { Worker } from 'node:worker_threads';

import { afterEach, describe, expect, it } from 'vitest';

import { type RunLimits, runLimitsOf, SCRIPT_LIMITS } from '@mandor/script';

import { newScriptSlots, startScriptWorker } from '../../src/script/start-script-worker.js';
import type { WorkerSlots } from '../../src/script/worker-slots.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/scripted-script-worker.mjs', import.meta.url));
const opened: WorkerSlots<Worker>[] = [];

function slotsOf(limit: number, runLimits?: () => RunLimits): WorkerSlots<Worker> {
    const slots = newScriptSlots(FIXTURE, {
        limit,
        idleMs: 60_000,
        ...(runLimits === undefined ? {} : { runLimits }),
    });

    opened.push(slots);

    return slots;
}

function threadOf(
    outcome: Awaited<ReturnType<ReturnType<typeof startScriptWorker>['run']>>,
): string {
    if (!outcome.ok) {
        throw new Error(outcome.error.message);
    }

    return outcome.output;
}

afterEach(() => {
    for (const slots of opened.splice(0)) {
        slots.close();
    }
});

describe('a chain of scripts', () => {
    it('gives the output of a script', async () => {
        const chain = startScriptWorker(slotsOf(1));

        expect(await chain.run('ok')).toEqual({ ok: true, output: 'ok' });
    });

    it('runs its scripts one after another on the same worker', async () => {
        const chain = startScriptWorker(slotsOf(1));
        const first = threadOf(await chain.run('thread'));
        const second = threadOf(await chain.run('thread'));

        expect(second).toBe(first);
    });

    it('takes another worker for the script after one that was thrown away', async () => {
        const chain = startScriptWorker(slotsOf(1));
        const first = threadOf(await chain.run('thread'));

        await chain.run('die');

        const second = threadOf(await chain.run('thread'));

        expect(second).not.toBe(first);
    });

    it('throws a worker away after a fault of the engine, and goes on with a new one', async () => {
        const chain = startScriptWorker(slotsOf(1));
        const first = threadOf(await chain.run('thread'));

        await chain.run('fault-memory');

        expect(threadOf(await chain.run('thread'))).not.toBe(first);
    });

    it('serves two chains of the same app with two workers when the limit allows', async () => {
        const slots = slotsOf(2);
        const [one, other] = await Promise.all([
            startScriptWorker(slots).run('thread'),
            startScriptWorker(slots).run('thread'),
        ]);

        expect(threadOf(one)).not.toBe(threadOf(other));
    });

    it('makes the second chain wait for the only worker, and serves both', async () => {
        const slots = slotsOf(1);
        const [one, other] = await Promise.all([
            startScriptWorker(slots).run('thread'),
            startScriptWorker(slots).run('thread'),
        ]);

        expect(threadOf(one)).toBe(threadOf(other));
    });

    it('cancels the script in flight when the caller aborts, and frees the worker', async () => {
        const slots = slotsOf(1);
        const chain = startScriptWorker(slots);
        const controller = new AbortController();
        const running = chain.run('hang', controller.signal);

        controller.abort();

        expect(await running).toMatchObject({ ok: false, error: { errorName: 'Cancelled' } });
        expect(await chain.run('ok')).toEqual({ ok: true, output: 'ok' });
    });

    it('cancels a script that still waits for a worker', async () => {
        const slots = slotsOf(1);
        const chain = startScriptWorker(slots);
        const holding = chain.run('hang', undefined);
        const controller = new AbortController();
        const waiting = startScriptWorker(slots).run('ok', controller.signal);

        controller.abort();

        expect(await waiting).toMatchObject({ ok: false, error: { errorName: 'Cancelled' } });

        chain.close();
        await holding;
    });

    it('cancels the script in flight on close, and refuses the next', async () => {
        const chain = startScriptWorker(slotsOf(1));
        const running = chain.run('hang');

        chain.close();

        expect(await running).toMatchObject({ ok: false, error: { errorName: 'Cancelled' } });
        expect(await chain.run('ok')).toMatchObject({
            ok: false,
            error: { errorName: 'Cancelled' },
        });
    });

    it('says the workers are closed when the app closed them', async () => {
        const slots = slotsOf(1);
        const chain = startScriptWorker(slots);

        slots.close();

        expect(await chain.run('ok')).toEqual({
            ok: false,
            error: { message: 'The script workers are closed', errorName: 'Closed' },
        });
    });

    it('makes each worker with the limits of the moment, and a new one after a renew', async () => {
        let current: RunLimits = SCRIPT_LIMITS;
        const slots = slotsOf(1, () => current);
        const chain = startScriptWorker(slots);
        const before = JSON.parse(threadOf(await chain.run('made'))) as Record<string, number>;

        current = runLimitsOf({ maxSeconds: 5, maxBodyMb: 25 });
        slots.renew();

        const after = JSON.parse(threadOf(await chain.run('made'))) as Record<string, number>;

        expect(before).toMatchObject({ memoryBytes: SCRIPT_LIMITS.memoryBytes, heapMb: 32 });
        expect(after).toMatchObject({ memoryBytes: current.memoryBytes, heapMb: 300 });
        expect(after['threadId']).not.toBe(before['threadId']);
    });

    it('tells the worker the time and the output each script has', async () => {
        const allowed = { runMs: 30_000, outputBytes: 7_000_000 };
        const chain = startScriptWorker(slotsOf(1), allowed);

        expect(await chain.run('allowed')).toEqual({ ok: true, output: JSON.stringify(allowed) });
    });

    it('gives a script the time and the output of the factory when nobody says others', async () => {
        const { runMs, outputBytes } = SCRIPT_LIMITS;

        expect(await startScriptWorker(slotsOf(1)).run('allowed')).toEqual({
            ok: true,
            output: JSON.stringify({ runMs, outputBytes }),
        });
    });

    it('cuts a script at the time it is given', async () => {
        const chain = startScriptWorker(slotsOf(1), { runMs: 100, slackMs: 0 });

        expect(await chain.run('hang')).toMatchObject({
            ok: false,
            error: { errorName: 'Timeout' },
        });
    });

    it('gives the answer of main to a script that sends', async () => {
        const chain = startScriptWorker(slotsOf(1), { onSend: () => Promise.resolve('reply') });

        expect(
            await chain.run(JSON.stringify({ event: 'onBeforeRequest', behavior: 'send-wait' })),
        ).toEqual({ ok: true, output: 'got:reply' });
    });
});
