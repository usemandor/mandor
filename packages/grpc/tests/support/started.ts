import { onTestFinished } from 'vitest';

/** Stops what the test started when it ends, however it ends. */
export async function started<T extends { stop: () => void }>(server: Promise<T>): Promise<T> {
    const ready = await server;

    onTestFinished(() => {
        ready.stop();
    });

    return ready;
}
