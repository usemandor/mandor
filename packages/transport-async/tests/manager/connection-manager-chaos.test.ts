import { afterEach, describe, expect, it, vi } from 'vitest';

import { chaosPlayer, type ChaosRun } from '../support/chaos-player.js';
import {
    CHAOS_ID,
    CHAOS_RECONNECT,
    CHAOS_WIRES,
    type ChaosPeer,
    type ChaosWire,
} from '../support/chaos-wires.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';
import { seededRandom } from '../support/seeded-random.js';
import { waitFor } from '../support/wait-for.js';

/** The cuts of one run, each on a socket that was open. */
const CUTS = 50;

/** Longer than any socket needs to stay open for its drop to count as new trouble. */
const LONG_OPEN_MS = 60 * 60 * 1_000;

/** How long the clocks of a closed socket may take to go on a loaded machine. */
const SETTLE_MS = 10_000;

let peer: ChaosPeer | undefined;
let watched: ManagerWatch | undefined;

afterEach(async () => {
    vi.useRealTimers();
    watched?.manager.disposeAll();
    await peer?.close();
    peer = undefined;
    watched = undefined;
});

/** The clocks of the process that are still ticking: a connection that was closed leaves none. */
function activeTimers(): number {
    return process.getActiveResourcesInfo().filter((resource) => resource === 'Timeout').length;
}

/**
 * The clocks still ticking once the sockets that closed have been heard closing. A socket
 * keeps a clock until its end is read (the close handshake of `ws`, the ping of the engine),
 * and a loaded machine reads it late. It waits by turns of the loop, which set no clock: a
 * clock nobody clears is still there when `SETTLE_MS` runs out.
 */
async function settledTimers(most: number): Promise<number> {
    const until = performance.now() + SETTLE_MS;

    while (activeTimers() > most && performance.now() < until) {
        await new Promise<void>((resolve) => {
            setImmediate(resolve);
        });
    }

    return activeTimers();
}

function reconnections(watch: ManagerWatch): number {
    return watch.states.filter((push) => push.state === 'reconnecting').length;
}

function arrivals(heard: string[], id: string): number {
    return heard.filter((each) => each === id).length;
}

/** Messages the server heard more than once, with how many times. */
function heardTwice(run: ChaosRun, heard: string[]): string[] {
    return run.offered
        .map((offer) => ({ id: offer.id, times: arrivals(heard, offer.id) }))
        .filter((offer) => offer.times > 1)
        .map((offer) => `${offer.id} x${String(offer.times)}`);
}

/** Messages the client gave as sent that never arrived, when the transport owes them. */
function lost(wire: ChaosWire, run: ChaosRun, heard: string[]): string[] {
    return run.offered
        .filter((offer) => !(wire.lossy && offer.exposed))
        .filter((offer) => arrivals(heard, offer.id) === 0)
        .map((offer) => offer.id);
}

/** Messages the client refused to send that the server heard all the same. */
function writtenRefused(run: ChaosRun, heard: string[]): string[] {
    return run.refused.filter((id) => arrivals(heard, id) > 0);
}

/** A drop after a long stay open counts from one again, so the attempts went back to zero. */
async function expectAttemptsRestart(watch: ManagerWatch, server: ChaosPeer): Promise<void> {
    const before = reconnections(watch);

    const clock = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + LONG_OPEN_MS);

    server.cut();
    await waitFor(() => {
        expect(reconnections(watch)).toBe(before + 1);
    });
    clock.mockRestore();

    expect(watch.states.filter((push) => push.state === 'reconnecting').at(-1)?.attempt).toBe(1);
}

async function playChaos(
    wire: ChaosWire,
): Promise<{ run: ChaosRun; watch: ManagerWatch; server: ChaosPeer }> {
    const server = await wire.start();
    const watch = watchManager({ reconnect: CHAOS_RECONNECT });

    peer = server;
    watched = watch;
    await wire.open(watch, server);

    const player = chaosPlayer(wire, watch, server, seededRandom(wire.seed));
    const run = await player.play(CUTS);

    // The marker goes behind everything the run gave: once it is heard, the rest has settled.
    await player.whenOpen();
    await player.send();

    return { run, watch, server };
}

describe('a connection cut fifty times with messages in between', () => {
    it.each(CHAOS_WIRES.map((wire) => [wire.name, wire] as const))(
        'keeps one socket, every message once and its operation, over %s',
        async (_name, wire) => {
            const timers = activeTimers();
            const { run, watch, server } = await playChaos(wire);

            await waitFor(() => {
                expect(lost(wire, run, server.heard())).toEqual([]);
            });

            expect(run.cuts).toBe(CUTS);
            // Every cut took a live socket away, so each one made the connection dial once more.
            expect(server.accepted()).toBe(CUTS + 1);
            expect(run.offered.length).toBeGreaterThan(10);
            expect(server.peakLive()).toBe(1);
            expect(heardTwice(run, server.heard())).toEqual([]);
            expect(writtenRefused(run, server.heard())).toEqual([]);
            expect(watch.states.filter((push) => push.state === 'error')).toEqual([]);
            expect(watch.states.at(-1)).toEqual({ connectionId: CHAOS_ID, state: 'open' });

            await expectAttemptsRestart(watch, server);
            await waitFor(() => {
                expect(watch.states.at(-1)?.state).toBe('open');
            });

            await watch.manager.close({ connectionId: CHAOS_ID });
            await waitFor(() => {
                expect(server.live()).toBe(0);
                expect(watch.states.at(-1)?.state).toBe('closed');
            });

            // The server goes first, and with it every clock it kept for a client: what is left
            // ticking was set by the connection. Counted by turns of the loop, since a wait holds
            // two clocks.
            peer = undefined;
            await server.close();

            expect(await settledTimers(timers)).toBeLessThanOrEqual(timers);
        },
    );
});

describe('a subscription that resumes', () => {
    it('is asked again once by every socket that opened after a cut, under the same id', async () => {
        const wire = CHAOS_WIRES.find((each) => each.resumed !== undefined);

        if (wire?.resumed === undefined) {
            throw new Error('one of the wires keeps a subscription');
        }

        const { watch, server } = await playChaos(wire);

        await waitFor(() => {
            const opens = watch.states.filter((push) => push.state === 'open').length;

            expect(arrivals(server.heard(), wire.resumed ?? '')).toBe(opens);
        });
    });
});

describe('the generator of the seed', () => {
    it('gives the same sequence for the same seed, and numbers inside [0, 1)', () => {
        const first = seededRandom(7);
        const second = seededRandom(7);
        const run = Array.from({ length: 200 }, () => first());

        expect(Array.from({ length: 200 }, () => second())).toEqual(run);
        expect(run.every((value) => value >= 0 && value < 1)).toBe(true);
        expect(new Set(run).size).toBeGreaterThan(190);
        expect(seededRandom(8)()).not.toBe(seededRandom(7)());
    });
});
