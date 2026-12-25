import { MIB_BYTES } from '@mandor/schema';

import { SCRIPT_LIMITS } from './script-limits.js';

/** What one script costs a chain: the chain has room for as many whole scripts as with the factory. */
const SCRIPTS_PER_CHAIN = SCRIPT_LIMITS.chainMs / SCRIPT_LIMITS.runMs;

/** Memory a script needs for each byte of the body it parses, measured on the smallest objects. */
const MEMORY_PER_PAYLOAD_BYTE = 24;

/** What the person chooses of the limits of a script: seconds of work and megabytes of body. */
export type ScriptSettings = { maxSeconds: number; maxBodyMb: number };

/** The limits that follow from what the person chose. `SCRIPT_LIMITS` are those of the factory. */
export type RunLimits = Record<
    'runMs' | 'chainMs' | 'payloadBytes' | 'outputBytes' | 'messageQueueBytes' | 'memoryBytes',
    number
>;

/**
 * The one place a choice becomes limits. A bigger body needs more room in the queue of messages
 * and more memory to be parsed; neither ever goes under its factory value. What a script writes
 * grows with it too: JSON spells a quote in two bytes, and the console rides beside the body.
 */
export function runLimitsOf({ maxSeconds, maxBodyMb }: ScriptSettings): RunLimits {
    const runMs = maxSeconds * 1000;
    const payloadBytes = maxBodyMb * MIB_BYTES;

    return {
        runMs,
        chainMs: runMs * SCRIPTS_PER_CHAIN,
        payloadBytes,
        outputBytes: 2 * payloadBytes + SCRIPT_LIMITS.consoleBytes,
        messageQueueBytes: Math.max(SCRIPT_LIMITS.messageQueueBytes, 2 * payloadBytes),
        memoryBytes: Math.max(SCRIPT_LIMITS.memoryBytes, MEMORY_PER_PAYLOAD_BYTE * payloadBytes),
    };
}
