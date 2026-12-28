import { beforeAll, describe, expect, it } from 'vitest';

import { runScript } from '../../../src/engine/run-script.js';
import { HOST_TIMERS } from '../../../src/engine/timer-queue.js';
import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { consoleOf, inputOf } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

type Planned = { delay: number; kind: 'timeout' | 'micro' | 'promise' | 'interval' | 'cancelled' };

/**
 * Delays far enough apart that the real timers of Node cannot swap two of them, nor any run of an
 * interval. The clock of Windows moves in steps of 16 ms: three runs of an interval of none take
 * 48, and two of 100 end by 232.
 */
const DELAYS = [0, 1, 100, 300];
const KINDS = ['timeout', 'micro', 'promise', 'interval', 'cancelled'] as const;

function randomPlan(length: number): Planned[] {
    return Array.from({ length }, () => ({
        delay: DELAYS[Math.floor(Math.random() * DELAYS.length)] ?? 0,
        kind: KINDS[Math.floor(Math.random() * KINDS.length)] ?? 'timeout',
    }));
}

/** The same program for both: it writes, in the order things run, one label per turn. */
const PROGRAM = `
const write = (label) => {
    order.push(label);
    queueMicrotask(() => order.push('micro of ' + label));
};
plan.forEach(({ delay, kind }, index) => {
    const label = kind + index + ':' + delay;
    const act = {
        timeout: () => setTimeout((extra) => write(label + extra), delay, '!'),
        micro: () => queueMicrotask(() => order.push(label)),
        promise: () => Promise.resolve().then(() => order.push(label)),
        interval: () => {
            let runs = 0;
            const id = setInterval(() => {
                runs += 1;
                write(label + ' run ' + runs);
                if (runs === (delay > 1 ? 2 : 3)) {
                    clearInterval(id);
                }
            }, delay);
        },
        cancelled: () => clearTimeout(setTimeout(() => order.push('never'), delay)),
    };
    act[kind]();
});
await new Promise((done) => setTimeout(done, 1000));
`;

async function inNode(plan: Planned[]): Promise<string[]> {
    const order: string[] = [];
    // The program is a constant of this test, run by Node itself to say what it does.
    const run = Reflect.construct(Function, [
        'plan',
        'order',
        `return (async () => {${PROGRAM}})();`,
    ]) as (given: Planned[], into: string[]) => Promise<void>;

    await run(plan, order);

    return order;
}

describe('the timers of a script', () => {
    it.each([1, 2, 3, 4])('run in the order Node runs them, at random (%i)', async () => {
        const plan = randomPlan(10);
        const lines = await consoleOf(
            wasm,
            `const plan = ${JSON.stringify(plan)}; const order = []; ${PROGRAM}
            console.log(order.join(';'));`,
        );

        expect(lines).toEqual([(await inNode(plan)).join(';')]);
    });

    it('lets one that is due later run after what a callback schedules before it', async () => {
        await expect(
            consoleOf(
                wasm,
                `const order = [];
                await new Promise((done) => {
                    setTimeout(() => { order.push('a'); setTimeout(() => order.push('b'), 5); }, 5);
                    setTimeout(() => { order.push('c'); done(); }, 80);
                });
                console.log(order.join());`,
            ),
        ).resolves.toEqual(['a,b,c']);
    });

    it('counts a wait against the time of the script, and stops it there', async () => {
        const began = performance.now();
        const result = await runScript(
            wasm,
            inputOf(`setTimeout(() => console.log('late'), 60000);`),
            {
                runMs: 120,
            },
        );

        expect(performance.now() - began).toBeLessThan(5000);
        expect(result).toMatchObject({ ok: false, fault: 'timeout' });
    });

    it('stops an interval nobody clears at the limit', async () => {
        const result = await runScript(wasm, inputOf(`setInterval(() => {}, 5);`), { runMs: 80 });

        expect(result).toMatchObject({ ok: false, fault: 'timeout' });
    });

    it('reports what a callback throws, and runs nothing after it', async () => {
        const result = await runScript(
            wasm,
            inputOf(
                `setTimeout(() => { throw new Error('in the timer'); }, 1);
                setTimeout(() => console.log('after'), 20);`,
            ),
        );

        expect(result.ok && result.output.error?.message).toBe('in the timer');
        expect(result.ok && result.output.logs).toEqual([]);
    });

    it('refuses what is no function, and leaves no name of the queue to a script without them', async () => {
        await expect(
            consoleOf(wasm, `try { setTimeout('x = 1', 1); } catch (e) { console.log(e.name); }`),
        ).resolves.toEqual(['TypeError']);
        await expect(
            consoleOf(wasm, `console.log(typeof globalThis['${HOST_TIMERS}']);`),
        ).resolves.toEqual(['undefined']);
    });
});
