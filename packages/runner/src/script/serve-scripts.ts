import { parentPort, workerData } from 'node:worker_threads';

import { sizeNameOf } from '@mandor/schema';
import {
    SCRIPT_LIMITS,
    scriptRunInputSchema,
    workerMessageSchema,
    type ScriptRunInput,
    type WorkerMessage,
} from '@mandor/script';
import { newEngine, type Engine } from '@mandor/script/engine';
import { z } from 'zod';

import { newScriptLink, type ScriptLink } from './script-link.js';

/** The side of the port the worker uses: what `parentPort` is, and what a test can double. */
export type ScriptPort = {
    on(event: 'message', listener: (value: unknown) => void): unknown;
    postMessage(message: WorkerMessage): void;
};

export type ScriptServerOptions = {
    /** Where main talks to this worker; `parentPort` by default. */
    port?: ScriptPort | null;
    /** The engine; one is made on start by default, and kept for every script of the worker. */
    engine?: Promise<Engine>;
    /** What main made the worker with; `workerData` by default. */
    data?: unknown;
    /** Ends the thread once an instance can no longer be trusted. */
    exit?: () => void;
};

type Ended = Extract<WorkerMessage, { kind: 'done' | 'failed' }>;

type Failed = Extract<WorkerMessage, { kind: 'failed' }>;

type RunMessage = Extract<WorkerMessage, { kind: 'run' }>;

function endOf(
    runId: string,
    result: Awaited<ReturnType<Engine['runScript']>>,
    limit: number = SCRIPT_LIMITS.outputBytes,
): Ended {
    if (!result.ok) {
        return { kind: 'failed', runId, error: result.error, fault: result.fault };
    }

    const output = JSON.stringify(result.output);
    const spent = result.fault === undefined ? {} : { fault: result.fault };

    if (Buffer.byteLength(output) > limit) {
        return {
            kind: 'failed',
            runId,
            error: {
                message: `The output is bigger than ${sizeNameOf(limit)}`,
                errorName: 'OutputTooLarge',
                limit,
            },
            ...spent,
        };
    }

    return { kind: 'done', runId, output, ...spent };
}

const workerDataSchema = z.object({ memoryBytes: z.number().int().positive() });

/** The memory main made this worker with; none when it said nothing: that of the factory. */
function memoryOf(data: unknown): number | undefined {
    const parsed = workerDataSchema.safeParse(data);

    return parsed.success ? parsed.data.memoryBytes : undefined;
}

/** The input of a run as main wrote it: JSON text of a `ScriptRunInput`, or nothing. */
function inputOf(text: string): ScriptRunInput | undefined {
    try {
        const parsed = scriptRunInputSchema.safeParse(JSON.parse(text));

        return parsed.success ? parsed.data : undefined;
    } catch {
        return undefined;
    }
}

const NOT_AN_INPUT: Failed['error'] = {
    message: 'The input of the run is not a valid input',
    errorName: 'InvalidInput',
};

function trapped(runId: string, cause: unknown): Failed {
    return {
        kind: 'failed',
        runId,
        error: { message: String(cause), errorName: 'EngineTrap' },
        fault: 'trap',
    };
}

/**
 * The body of the worker of scripts: it makes the engine once, then runs the scripts main sends
 * one at a time and answers each with a `done` or a `failed`. A script that sends talks to main through a link
 * of its run: the `sent` main answers with goes to it. A message that is not of the protocol is
 * ignored, and so is a `sent` for a run that is over: main is the one that judges the protocol.
 * Imported from the main thread it does nothing, since there is no parent to answer.
 */
export function serveScripts(options: ScriptServerOptions = {}): void {
    const port = options.port === undefined ? parentPort : options.port;

    if (port === null) {
        return;
    }

    const engine = options.engine ?? newEngine(memoryOf(options.data ?? workerData));
    const exit = options.exit ?? ((): void => process.exit(0));

    // The runs that wait for an answer of main, by the id of the run.
    const links = new Map<string, ScriptLink>();

    async function run({ runId, input, runMs, outputBytes }: RunMessage): Promise<void> {
        const own = newScriptLink(runId, { postMessage: (message) => port?.postMessage(message) });

        links.set(runId, own);

        try {
            const ready = await engine;

            port?.postMessage({ kind: 'started', runId });

            const parsed = inputOf(input);
            const ended: Ended =
                parsed === undefined
                    ? { kind: 'failed', runId, error: NOT_AN_INPUT }
                    : endOf(runId, await ready.runScript(parsed, own.link, runMs), outputBytes);

            port?.postMessage(ended);

            if (ended.fault !== undefined) {
                exit();
            }
        } catch (cause) {
            port?.postMessage(trapped(runId, cause));
            exit();
        } finally {
            links.delete(runId);
        }
    }

    // What the worker does with each kind main sends; the other kinds it ignores.
    const fromMain: {
        [K in WorkerMessage['kind']]?: (message: Extract<WorkerMessage, { kind: K }>) => void;
    } = {
        run: (message) => {
            void run(message);
        },
        sent: ({ runId, sendId, reply }) => {
            links.get(runId)?.accept({ sendId, reply });
        },
    };

    port.on('message', (value) => {
        const message = workerMessageSchema.safeParse(value);

        if (message.success) {
            (fromMain[message.data.kind] as ((message: WorkerMessage) => void) | undefined)?.(
                message.data,
            );
        }
    });
}
