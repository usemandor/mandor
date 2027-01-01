import type { LiveConnectionSizing } from './live-connection.js';
import type { ReconnectPolicy } from './reconnect-policy.js';

export type ConnectionManagerOptions = {
    /** Hard ceiling of buffered records per connection. The oldest are dropped past it. */
    bufferMax?: number;
    /** Records that trigger an immediate flush. */
    batchSize?: number;
    /** How long a partial batch waits before flushing. */
    batchWindowMs?: number;
    reconnect?: ReconnectPolicy;
};

/** How the activity of each connection is batched, with what nobody chose filled in. */
export function sizingOf(options: ConnectionManagerOptions): LiveConnectionSizing {
    return {
        batchSize: options.batchSize ?? 100,
        batchWindowMs: options.batchWindowMs ?? 50,
        bufferMax: options.bufferMax ?? 1_000,
    };
}
