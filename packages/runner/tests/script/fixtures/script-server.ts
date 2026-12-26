import { EventEmitter } from 'node:events';

import type { ScriptRunInput, ScriptRunOutput, WorkerMessage } from '@mandor/script';
import type { Engine } from '@mandor/script/engine';

import type { ScriptPort } from '../../../src/script/serve-scripts.js';

/** `posted` leaves out the `started` that begins each run; `all` keeps it. */
export function newPort() {
    const events = new EventEmitter();
    const all: WorkerMessage[] = [];
    const posted: WorkerMessage[] = [];
    const port: ScriptPort = {
        on: (event, listener) => events.on(event, listener),
        postMessage: (message) => {
            all.push(message);

            if (message.kind !== 'started') {
                posted.push(message);
            }
        },
    };

    return { port, all, posted, receive: (value: unknown) => events.emit('message', value) };
}

/** An engine that runs what the test says. */
export function engineOf(runScript: Engine['runScript']): Promise<Engine> {
    return Promise.resolve({ runScript });
}

export const EMPTY: ScriptRunOutput = { effects: [], logs: [], tests: [] };

/** A result that ends well with an output that holds only one line of console. */
export function saying(text: string): ReturnType<Engine['runScript']> {
    return Promise.resolve({ ok: true, output: { ...EMPTY, logs: [{ level: 'log', text }] } });
}

export const INPUT: ScriptRunInput = {
    event: 'onBeforeRequest',
    source: 'console.log(1)',
    snapshot: { variables: [], info: { event: 'onBeforeRequest', name: 'a request' } },
};

export const RUN = { kind: 'run', runId: 'r1', input: JSON.stringify(INPUT) } as const;
