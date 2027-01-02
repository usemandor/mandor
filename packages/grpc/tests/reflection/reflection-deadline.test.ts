import { describe, expect, it } from 'vitest';

import { loadReflectionContract } from '../../src/reflection/load-reflection-contract.js';
import { DEFAULT_REFLECTION_DEADLINE_MS } from '../../src/reflection/reflection-deadline.js';
import { reply, startRawServer } from '../support/raw-server.js';
import { started } from '../support/started.js';

/** The `grpc-timeout` a reading announces, in milliseconds. */
async function announcedBy(deadlineMs: number | undefined): Promise<number | undefined> {
    let header: unknown;
    const server = await started(
        startRawServer((stream, headers) => {
            header = headers['grpc-timeout'];
            reply(stream, {});
        }),
    );

    await expect(loadReflectionContract({ url: server.url, deadlineMs })).rejects.toThrow(
        'the server closed without answering',
    );

    if (typeof header !== 'string') {
        return undefined;
    }

    return Number.parseInt(header, 10) * (header.endsWith('S') ? 1000 : 1);
}

describe('how long a reading waits', () => {
    it('has a deadline of its own', async () => {
        const announced = await announcedBy(undefined);

        expect(DEFAULT_REFLECTION_DEADLINE_MS).toBe(30_000);
        expect(announced).toBeGreaterThan(DEFAULT_REFLECTION_DEADLINE_MS - 10_000);
        expect(announced).toBeLessThanOrEqual(DEFAULT_REFLECTION_DEADLINE_MS);
    });

    it('has none when asked for none', async () => {
        expect(await announcedBy(0)).toBeUndefined();
    });

    it('says the server did not answer once it passes', async () => {
        const mute = await started(startRawServer(() => undefined));

        await expect(
            loadReflectionContract({ url: mute.url, deadlineMs: 100 }),
        ).rejects.toMatchObject({
            kind: 'failed',
            message: 'the server did not answer the reading within 100 ms',
            end: { code: 4 },
        });
    });
});
