import { connect, createServer, type Socket } from 'node:net';

import { closer, listening } from './network-servers.js';

export type StallingRelay = {
    /** Where a client dials to reach the server through the relay. */
    url: string;
    /** Takes nothing more from the client: what it writes piles up on its side. */
    stall: () => void;
    /** Breaks every line of the client, with nothing said, and takes no other. */
    cut: () => void;
    close: () => Promise<void>;
};

/** A line to a server that a test can hold still and then break, whatever protocol it carries. */
export async function startStallingRelay(target: string): Promise<StallingRelay> {
    const lines = new Set<Socket>();
    let stalled = false;
    let gone = false;
    const server = createServer((line) => {
        if (gone) {
            line.destroy();

            return;
        }

        const far = connect(Number(new URL(target).port), '127.0.0.1');

        lines.add(line);
        line.on('error', () => undefined);
        far.on('error', () => undefined);
        line.on('close', () => {
            lines.delete(line);
            far.destroy();
        });
        far.on('close', () => line.destroy());
        line.pipe(far);
        far.pipe(line);

        if (stalled) {
            line.unpipe();
            line.pause();
        }
    });
    const port = await listening(server);
    const close = closer(server);

    return {
        url: `${new URL(target).protocol}//127.0.0.1:${String(port)}`,
        stall: () => {
            stalled = true;

            for (const line of lines) {
                line.unpipe();
                line.pause();
            }
        },
        cut: () => {
            gone = true;

            for (const line of lines) {
                line.destroy();
            }
        },
        close,
    };
}
