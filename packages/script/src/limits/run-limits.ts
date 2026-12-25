import { SCRIPT_LIMITS } from './script-limits.js';

const MIB = 1024 * 1024;

/** What one script costs a chain: the chain has room for as many whole scripts as with the factory. */
const SCRIPTS_PER_CHAIN = SCRIPT_LIMITS.chainMs / SCRIPT_LIMITS.runMs;

/** Memory a script needs for each byte of the body it parses, measured on the smallest objects. */
const MEMORY_PER_PAYLOAD_BYTE = 24;

/** What the person chooses of the limits of a script: seconds of work and megabytes of body. */
export type ScriptSettings = { maxSeconds: number; maxBodyMb: number };

/** The limits that follow from what the person chose. `SCRIPT_LIMITS` are those of the factory. */
export type RunLimits = Record<
    'runMs' | 'chainMs' | 'payloadBytes' | 'messageQueueBytes' | 'memoryBytes',
    number
>;

/**
 * The one place a choice becomes limits. A bigger body needs more room in the queue of messages
 * and more memory to be parsed; neither ever goes under its factory value.
 */
export function runLimitsOf({ maxSeconds, maxBodyMb }: ScriptSettings): RunLimits {
    const runMs = maxSeconds * 1000;
    const payloadBytes = maxBodyMb * MIB;

    return {
        runMs,
        chainMs: runMs * SCRIPTS_PER_CHAIN,
        payloadBytes,
        messageQueueBytes: Math.max(SCRIPT_LIMITS.messageQueueBytes, 2 * payloadBytes),
        memoryBytes: Math.max(SCRIPT_LIMITS.memoryBytes, MEMORY_PER_PAYLOAD_BYTE * payloadBytes),
    };
}

/** A limit in bytes as the megabytes the person reads it in. */
export function megabytesOf(bytes: number): number {
    return bytes / MIB;
}
