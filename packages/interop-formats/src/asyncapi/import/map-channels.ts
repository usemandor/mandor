import type { AsyncAPIDocumentInterface, ChannelInterface } from '@asyncapi/parser';
import { type InteropChannel, nameOr } from '@mandor/interop-core';

import { filledAddress } from './channel-parameters.js';
import { rawNamed } from './map-servers.js';
import { unknownKeys } from '../document/unknown-keys.js';

const KNOWN = [
    'description',
    'publish',
    'subscribe',
    'address',
    'messages',
    'servers',
    'parameters',
];

/**
 * Every address the traffic travels. The document's own name for the channel becomes the IR
 * name — it is what the folder will be called — and the wire address travels apart, because in
 * 3.x the two stopped being the same word. Bindings and anything unclaimed stay in `extras`.
 */
export function channelsOf(
    document: AsyncAPIDocumentInterface,
    raw: Record<string, unknown>,
): InteropChannel[] {
    return document
        .channels()
        .all()
        .map((channel) => {
            const rawChannel = rawNamed(raw, 'channels', channel.id());
            const { address, filled } = filledAddress(channel);

            return {
                name: channel.id(),
                address: nameOr(address, channel.id()),
                ...(filled.length === 0 ? {} : { template: channel.address() ?? undefined }),
                description: channel.description(),
                ...serversOfChannel(channel, rawChannel),
                extras: rawChannel === undefined ? {} : unknownKeys(rawChannel, KNOWN),
            };
        });
}

/** The servers a channel names; the parser answers with all of them for one that names none. */
function serversOfChannel(
    channel: ChannelInterface,
    raw: Record<string, unknown> | undefined,
): Pick<InteropChannel, 'servers'> {
    if (raw?.['servers'] === undefined) {
        return {};
    }

    return {
        servers: channel
            .servers()
            .all()
            .map((server) => server.id()),
    };
}
