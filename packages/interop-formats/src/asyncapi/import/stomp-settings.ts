import type { InteropServer } from '@mandor/interop-core';
import { type StompOptions, stompOptionsSchema } from '@mandor/schema';

const { version } = stompOptionsSchema.shape;

/** What a STOMP server of a document says of how to connect: the version of the protocol. */
export function stompSettingsOf({ protocolVersion }: InteropServer): StompOptions | undefined {
    const said = version.catch(undefined).parse(protocolVersion);

    return said === undefined ? undefined : { version: said };
}
