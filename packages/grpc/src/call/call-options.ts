import type { Contract, MethodSummary } from '../contract/contract.js';
import type { MetadataEntry } from '../metadata/metadata-entry.js';
import type { GrpcConnection } from '../network/grpc-connection.js';

import type { ReportHandler } from './report-queue.js';

/** What one call says, whatever connection takes it. */
export type ChannelCallOptions = {
    contract: Contract;
    method: MethodSummary;
    /** On an open channel, its own instead of those the channel was opened with. */
    metadata?: readonly MetadataEntry[] | undefined;
    /** No deadline unless the request asks for one; zero asks for none. */
    deadlineMs?: number | undefined;
    /** Writes the fields of a response that hold their default. On unless turned off. */
    includeDefaults?: boolean | undefined;
    onReport: ReportHandler;
    /**
     * Told `true` when the server has no stream free for the call, which then waits, and `false`
     * when it goes out. Never told of a call that goes out at once.
     */
    onWaiting?: ((waiting: boolean) => void) | undefined;
};

export type GrpcCallOptions = GrpcConnection & Omit<ChannelCallOptions, 'onWaiting'>;
