import { status as Status } from '@grpc/grpc-js';

import { clientEndOf } from '../call/call-end-of.js';
import type { ChannelCallOptions } from '../call/call-options.js';
import type { CallEnd } from '../call/call-report.js';
import { GrpcCall } from '../call/grpc-call.js';
import type { GrpcConnection } from '../network/grpc-connection.js';
import type { GrpcLink } from '../network/grpc-link.js';
import type { LibraryTransport } from '../network/library-internals.js';
import { pingSession } from '../network/ping-session.js';
import { watchSession } from '../network/watch-session.js';

import { channelRoute } from './channel-route.js';
import {
    type ChannelDownReason,
    type ChannelState,
    type ChannelStateHandler,
    tellState,
} from './channel-state.js';
import { keepPinging } from './keep-pinging.js';
import { StreamSlots } from './stream-slots.js';

/** How long `check` waits for its answer unless told. */
const CHECK_TIMEOUT_MS = 5000;

/** The same for the pings of `keepaliveMs`, which may be behind a large message. */
const KEEPALIVE_TIMEOUT_MS = 20_000;

type Parts = {
    connection: GrpcConnection;
    link: GrpcLink;
    /** Already agreed with the server. */
    transport: LibraryTransport;
    onState: ChannelStateHandler;
};

/** One connection, opened, watched, and taking as many calls as the server allows. */
export class GrpcChannel {
    private readonly parts: Parts;
    private readonly slots: StreamSlots;
    private readonly calls = new Set<GrpcCall>();
    private state: ChannelState = { kind: 'open' };
    private readonly stopPinging: () => void;
    private checking: Promise<boolean> | undefined;
    private closing: Promise<void> | undefined;

    constructor(parts: Parts) {
        const { session } = parts.transport;

        this.parts = parts;
        // A server that names no limit reads as one nothing reaches.
        this.slots = new StreamSlots(() => Number(session.remoteSettings.maxConcurrentStreams));
        watchSession(session, ({ reason, message }) => {
            this.fall(reason, message);
        });
        this.stopPinging = keepPinging(parts.connection.keepaliveMs, () =>
            this.ping(KEEPALIVE_TIMEOUT_MS),
        );
    }

    /**
     * Starts a call on this connection, with the reports and errors of `startGrpcCall`. On a
     * channel that is down or closed it ends at once, saying so.
     */
    call(options: ChannelCallOptions): GrpcCall {
        const { connection, link } = this.parts;
        const metadata = options.metadata ?? connection.metadata;
        const route = channelRoute(link, this.slots, () => this.calls.delete(call));
        const call: GrpcCall = new GrpcCall({ ...options, metadata }, route);

        this.calls.add(call);

        if (this.state.kind === 'open') {
            call.dispatch();
        } else {
            // Not before the caller holds the call: it may still send to it.
            queueMicrotask(() => {
                call.refuse(this.refusal());
            });
        }

        return call;
    }

    /**
     * Pings the server, for when the machine wakes or the network comes back. With no answer in
     * time the channel falls with `keepalive`.
     */
    check(timeoutMs = CHECK_TIMEOUT_MS): Promise<boolean> {
        if (this.state.kind !== 'open') {
            return Promise.resolve(false);
        }

        this.checking ??= this.ping(timeoutMs).finally(() => {
            this.checking = undefined;
        });

        return this.checking;
    }

    /** Cancels the calls, says goodbye and resolves when no socket is left. */
    close(): Promise<void> {
        this.closing ??= this.shut();

        return this.closing;
    }

    private async ping(timeoutMs: number): Promise<boolean> {
        const { transport, link } = this.parts;
        const answered = await pingSession(transport.session, timeoutMs);

        if (!answered && this.state.kind === 'open') {
            transport.handleDisconnect();
            this.fall('keepalive', `No answer to a ping within ${String(timeoutMs)} ms`);
            // A server that says nothing never hangs up either.
            setImmediate(() => {
                link.dial.destroy();
            });
        }

        return answered && this.state.kind === 'open';
    }

    /** No reconnecting: who tries again, and when, is decided by whoever holds the channel. */
    private fall(reason: ChannelDownReason, message: string): void {
        if (this.state.kind !== 'open') {
            return;
        }

        this.state = { kind: 'down', reason, message };
        this.slots.stop();
        this.stopPinging();

        // Those on the wire end by what happens to them; those that wait are told here.
        for (const call of [...this.calls]) {
            call.refuse(this.refusal());
        }

        this.parts.link.close();
        tellState(this.parts.onState, this.state);
    }

    private refusal(): CallEnd {
        if (this.state.kind !== 'down') {
            return clientEndOf(Status.UNAVAILABLE, 'The connection is closed');
        }

        const message = `The connection is down: ${this.state.message}`;

        return clientEndOf(Status.UNAVAILABLE, message, 'unreachable');
    }

    private async shut(): Promise<void> {
        this.state = { kind: 'closed' };
        this.slots.stop();
        this.stopPinging();

        for (const call of [...this.calls]) {
            call.cancel();
        }

        await this.parts.link.hangUp();
        tellState(this.parts.onState, this.state);
    }
}
