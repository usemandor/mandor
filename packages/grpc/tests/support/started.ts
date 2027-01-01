import { afterEach } from 'vitest';

const stops: (() => void)[] = [];

afterEach(() => {
    stops.splice(0).forEach((stop) => {
        stop();
    });
});

/** Stops what the test started when it ends, however it ends. */
export async function started<T extends { stop: () => void }>(server: Promise<T>): Promise<T> {
    const ready = await server;

    stops.push(ready.stop);

    return ready;
}
