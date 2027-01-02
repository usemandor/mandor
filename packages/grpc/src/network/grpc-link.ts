import {
    Client,
    type ClientDuplexStream,
    logVerbosity,
    type Metadata,
    setLogVerbosity,
} from '@grpc/grpc-js';

import { toMetadata } from '../metadata/to-metadata.js';
import { DialRecord } from '../wire/dial-record.js';
import { watchWire } from '../wire/watch-wire.js';
import type { WireRecord } from '../wire/wire-record.js';

import { channelOf } from './channel-of.js';
import { closeForGood } from './close-for-good.js';
import { credentialsOf } from './credentials-of.js';
import { DialWhileWanted } from './dial-while-wanted.js';
import { DEFAULT_MAX_RECEIVE_BYTES, type GrpcConnection } from './grpc-connection.js';
import { ListenFirst } from './listen-first.js';
import { parseGrpcUrl } from './parse-grpc-url.js';

export type StreamRequest = {
    /** `/package.Service/Method`. */
    path: string;
    metadata: Metadata;
    /** As a moment, unset when the call has none. */
    deadline: number | undefined;
};

/** How long a server gets to hang up after the goodbye before its socket is destroyed. */
const HANG_UP_GRACE_MS = 1000;

// The library writes to the console on its own, of a proxy that fails for one. Nothing here may:
// what failed is told by the call, and the console belongs to the app or the CLI.
setLogVerbosity(logVerbosity.NONE);

function asIs(bytes: Buffer): Buffer {
    return bytes;
}

/** One connection to a server: what it dials, and the streams put on it. */
export class GrpcLink {
    readonly dial = new DialRecord();
    readonly client: Client;
    /** Host and port of the proxy it goes through. */
    readonly proxy: string | undefined;
    readonly maxReceiveBytes: number;
    private readonly prefix: string;
    private readonly dialling: DialWhileWanted;

    /**
     * Throws before touching the network when the URL or the certificates cannot be used. One that
     * listens first is slower to open, and is for finding out why another did not.
     */
    constructor(connection: GrpcConnection, { listensFirst = false } = {}) {
        const address = parseGrpcUrl(connection.url);
        const { userAgent } = toMetadata(connection.metadata);
        const channel = channelOf(address, connection, userAgent);

        const credentials = credentialsOf(address.secure, connection.tls);

        this.dialling = new DialWhileWanted(
            listensFirst ? new ListenFirst(credentials) : credentials,
        );
        this.prefix = address.prefix;
        this.proxy = channel.proxy;
        this.maxReceiveBytes = connection.maxReceiveBytes ?? DEFAULT_MAX_RECEIVE_BYTES;
        this.client = new Client(channel.target, this.dialling, channel.options);
    }

    /**
     * Puts a stream on the connection, dialling first if there is none, and writes into `record`
     * what that does. The four kinds of method are the same on the wire, so all go as a stream
     * both ways. Balanced by one `stopWatching`.
     */
    stream(record: WireRecord, request: StreamRequest): ClientDuplexStream<Buffer, Buffer> {
        const { path, metadata, deadline } = request;

        return watchWire(record, () =>
            this.client.makeBidiStreamRequest(
                `${this.prefix}${path}`,
                asIs,
                asIs,
                metadata,
                deadline === undefined ? {} : { deadline },
            ),
        );
    }

    /** Nothing is dialled from here on: left alone, the library connects again by itself. */
    seal(): void {
        this.dialling.stop();
        this.dial.seal();
    }

    /** Says goodbye, once the streams on it are over, and dials no more. */
    close(): void {
        this.seal();
        closeForGood(this.client);
    }

    /** Closes and resolves when no socket is left. */
    hangUp(): Promise<void> {
        this.close();

        return this.dial.hungUp(HANG_UP_GRACE_MS);
    }
}
