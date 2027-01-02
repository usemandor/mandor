import type { GrpcChannel } from '@mandor/grpc';

import { type DefinitionPlace, type FoundContract, grpcContractOf } from './grpc-contract-of.js';
import { GrpcSendError } from './grpc-send-error.js';

/** The contracts of gRPC connections, open or not. */
export type ChannelContracts = {
    /** Reads it again: the definition off the disk, or what the server describes now. */
    read: (place: DefinitionPlace, channel: GrpcChannel | undefined) => Promise<FoundContract>;
    /** What the server of this channel already described; a definition is always read again. */
    of: (place: DefinitionPlace, channel: GrpcChannel | undefined) => Promise<FoundContract>;
};

/**
 * Reflection is asked over the channel that is open, never over a second connection, and what it
 * answered is kept by channel: one that comes back is another, and is asked again.
 */
export function createChannelContracts(): ChannelContracts {
    const described = new WeakMap<GrpcChannel, FoundContract>();

    async function read(
        place: DefinitionPlace,
        channel: GrpcChannel | undefined,
    ): Promise<FoundContract> {
        if (place.definition !== undefined) {
            return grpcContractOf(place, { url: '' });
        }

        if (channel === undefined) {
            throw new GrpcSendError('request-unreachable', 'the connection is not open');
        }

        // The channel is what dials: no url of a second connection is needed.
        const found = await grpcContractOf(place, { url: '', channel });

        described.set(channel, found);

        return found;
    }

    return {
        read,
        of: async (place, channel) => {
            const asked = place.definition === undefined && channel !== undefined;

            return (asked ? described.get(channel) : undefined) ?? read(place, channel);
        },
    };
}
