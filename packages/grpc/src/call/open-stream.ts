import { Client, type ClientDuplexStream, logVerbosity, setLogVerbosity } from '@grpc/grpc-js';

import { toMetadata } from '../metadata/to-metadata.js';
import { channelOf } from '../network/channel-of.js';
import { credentialsOf } from '../network/credentials-of.js';
import { DialWhileWanted } from '../network/dial-while-wanted.js';
import { parseGrpcUrl } from '../network/parse-grpc-url.js';
import { watchWire } from '../wire/watch-wire.js';
import type { WireRecord } from '../wire/wire-record.js';

import type { GrpcCallOptions } from './call-options.js';

export type OpenStream = {
    client: Client;
    stream: ClientDuplexStream<Buffer, Buffer>;
    /** Told to stop once the call is let go, or the library may still connect. */
    dialling: DialWhileWanted;
    /** As the library was told it. */
    deadline: number | undefined;
    /** Host and port of the proxy it goes through. */
    proxy: string | undefined;
};

// The library writes to the console on its own, of a proxy that fails for one. Nothing here may:
// what failed is told by the call, and the console belongs to the app or the CLI.
setLogVerbosity(logVerbosity.NONE);

function asIs(bytes: Buffer): Buffer {
    return bytes;
}

/** Unset, or zero as settings write "no limit". */
function deadlineOf(deadlineMs: number | undefined): number | undefined {
    const limited = deadlineMs !== undefined && deadlineMs > 0;

    return limited ? Date.now() + deadlineMs : undefined;
}

/**
 * Opens a connection of its own and starts the call on it. The four kinds of method are the same
 * on the wire, so all go as a stream both ways. Throws before touching the network when the URL,
 * the metadata or the certificates cannot be used.
 */
export function openStream(options: GrpcCallOptions, record: WireRecord): OpenStream {
    const address = parseGrpcUrl(options.url);
    const { metadata, userAgent } = toMetadata(options.metadata);
    const channel = channelOf(address, options, userAgent);
    const dialling = new DialWhileWanted(credentialsOf(address.secure, options.tls));
    const { method } = options;
    const deadline = deadlineOf(options.deadlineMs);

    return watchWire(record, () => {
        const client = new Client(channel.target, dialling, channel.options);
        const stream = client.makeBidiStreamRequest(
            `${address.prefix}${method.path}`,
            asIs,
            asIs,
            metadata,
            deadline === undefined ? {} : { deadline },
        );

        return { client, stream, dialling, deadline, proxy: channel.proxy };
    });
}
