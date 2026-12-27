import type { SpillPort } from '../request/sync-request.js';
import type { BodySpill } from '../response/body-spill.js';
import type { SyncResponse } from '../response/sync-response.js';

/** A spill whose body is whole and not filed: nobody knows yet whether its response is the answer. */
type Complete = { spill: BodySpill; sha256: string };

export type HeldSpill = {
    /** What the hops of the send spill through. */
    port: SpillPort;
    /** Files the body of the response the send answers with, and names it there. */
    file: (response: SyncResponse) => Promise<SyncResponse>;
    /** Discards a body that was not filed: its hop was not the last one, or the send failed. */
    drop: () => Promise<void>;
};

/**
 * The spill of one send, held until its final response is known. The body of a followed 3xx or of
 * an answered Digest 401 is named by nothing afterwards: filed, it would stay on disk for good.
 */
export function heldSpill(port: SpillPort): HeldSpill {
    let held: Complete | undefined;

    return {
        port: {
            thresholdBytes: port.thresholdBytes,
            open: async () => {
                const spill = await port.open();

                return {
                    write: (chunk) => spill.write(chunk),
                    // The reference is the one `file` gets from the app, once the body stays.
                    finish: (sha256) => {
                        held = { spill, sha256 };

                        return Promise.resolve('');
                    },
                    abort: () => spill.abort(),
                };
            },
        },
        file: async (response) => {
            if (held === undefined || response.body.kind !== 'spilled') {
                return response;
            }

            const ref = await held.spill.finish(held.sha256);

            held = undefined;

            return { ...response, body: { ...response.body, ref } };
        },
        drop: async () => {
            const dropped = held;

            held = undefined;
            await dropped?.spill.abort().catch(() => undefined);
        },
    };
}
