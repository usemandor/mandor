import type { EngineHolder } from './stalled-upgrade.js';

/** How long an engine that opened has to hand its goodbye over before its lines are cut. */
export const GOODBYE_MS = 2_000;

/**
 * How an attempt that is being left has its lines cut. An engine that never opened holds nothing
 * the server knows by name, so they go at once: otherwise they would wait for the clock of the
 * handshake. One that opened has a session on the server, and `disconnect` is saying so: cut
 * then, between two polls, nothing reaches the server, which keeps the session until its
 * heartbeat gives up. Its lines stay for as long as the goodbye may take.
 */
export function cutAfterGoodbye(holder: Pick<EngineHolder, 'on'>, cut: () => void): () => void {
    let opened = false;

    holder.on('open', () => {
        opened = true;
    });

    return () => {
        if (!opened) {
            cut();

            return;
        }

        setTimeout(cut, GOODBYE_MS).unref();
    };
}
