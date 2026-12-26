import { describe, expect, it } from 'vitest';

import { runLimitsOf } from '../../src/limits/run-limits.js';
import { SCRIPT_LIMITS } from '../../src/limits/script-limits.js';

const MIB = 1024 * 1024;

describe('runLimitsOf', () => {
    it('gives, with the values the settings start at, exactly the limits of the factory', () => {
        const { runMs, chainMs, payloadBytes, outputBytes } = SCRIPT_LIMITS;
        const { messageQueueBytes, memoryBytes } = SCRIPT_LIMITS;

        expect(runLimitsOf({ maxSeconds: 5, maxBodyMb: 2 })).toEqual({
            runMs,
            chainMs,
            payloadBytes,
            outputBytes,
            messageQueueBytes,
            memoryBytes,
        });
    });

    it('gives a chain the time of six scripts', () => {
        expect(runLimitsOf({ maxSeconds: 60, maxBodyMb: 2 })).toMatchObject({
            runMs: 60_000,
            chainMs: 360_000,
        });
    });

    it('grows the queue and the memory with a body that needs more than the factory gives', () => {
        expect(runLimitsOf({ maxSeconds: 5, maxBodyMb: 25 })).toMatchObject({
            payloadBytes: 25 * MIB,
            messageQueueBytes: 50 * MIB,
            memoryBytes: 600 * MIB,
        });
    });

    it('has room for a body of nothing but quotes, and for the whole console beside it', () => {
        const { payloadBytes, outputBytes } = runLimitsOf({ maxSeconds: 5, maxBodyMb: 25 });
        const body = JSON.stringify('"'.repeat(payloadBytes / MIB)).length - 2;

        expect(outputBytes).toBe(body * MIB + SCRIPT_LIMITS.consoleBytes);
    });

    it('never takes the queue or the memory under those of the factory', () => {
        expect(runLimitsOf({ maxSeconds: 5, maxBodyMb: 1 })).toMatchObject({
            messageQueueBytes: SCRIPT_LIMITS.messageQueueBytes,
            memoryBytes: SCRIPT_LIMITS.memoryBytes,
        });
    });
});
