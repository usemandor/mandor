import {
    openGrpcChannel,
    type ChannelDownReason,
    type ChannelState,
    type GrpcChannel,
} from '@mandor/grpc';

import type { AsyncClient, AsyncClientEvents } from '../client/async-client.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { WsClientState } from '../client/ws-client-state.js';
import { assertSocketUrl } from '../url/assert-socket-url.js';
import type { GrpcClientOptions } from './grpc-client-options.js';
import { dialledGrpcConnection } from './grpc-connection-of.js';
import { grpcDialFailureOf } from './grpc-dial-failure-of.js';
import { GrpcDownError } from './grpc-down-error.js';

/** gRPC closes with no code of its own: these are the ones the other transports use. */
const GOODBYE = 1000;
const LINE_GONE = 1006;

/** A GOAWAY is the server going away; the rest is the line. */
const CODE_OF_DOWN: Record<ChannelDownReason, number> = {
    goaway: 1001,
    lost: LINE_GONE,
    keepalive: LINE_GONE,
};

/** Only these words come from the server: of a line that went, the code says it all. */
const SAID_BY_SERVER: ReadonlySet<ChannelDownReason> = new Set(['goaway']);

/**
 * A gRPC connection: one channel to a server, open once the server answered over HTTP/2, which
 * says nothing of any service. Calls go through `grpc`. A channel that falls is told as a drop,
 * and nothing is retried here.
 */
export class GrpcClient implements AsyncClient {
    private current: WsClientState = 'idle';
    private channel: GrpcChannel | undefined;
    private readonly dialing = new AbortController();

    /** What a close does, by the state it is asked in; a state not here is already on its way out. */
    private readonly farewells: Partial<Record<WsClientState, () => void>> = {
        connecting: () => {
            this.setState('closing');
            this.dialing.abort();
        },
        open: () => {
            this.setState('closing');
            void this.channel?.close().then(() => {
                this.goodbyeSaid();
            });
        },
    };

    /** What a channel that opened is for, by the state it finds: closed or disposed, for nothing. */
    private readonly arrivals: Partial<Record<WsClientState, (channel: GrpcChannel) => void>> = {
        connecting: (channel) => {
            this.channel = channel;
            this.setState('open');
        },
        closing: (channel) => {
            void channel.close();
            this.ended(GOODBYE);
        },
        closed: (channel) => {
            void channel.close();
        },
    };

    /** What an opening that failed is told as; a disposed client is told nothing. */
    private readonly failures: Partial<Record<WsClientState, (error: Error) => void>> = {
        connecting: (error) => {
            this.broke(error);
            this.ended(LINE_GONE);
        },
        closing: () => {
            this.ended(GOODBYE);
        },
    };

    constructor(
        private readonly url: string,
        private readonly events: AsyncClientEvents,
        private readonly options: GrpcClientOptions = {},
    ) {}

    get state(): WsClientState {
        return this.current;
    }

    /** The open channel, for calls and for reflection. */
    get grpc(): GrpcChannel | undefined {
        if (this.current !== 'open') {
            return undefined;
        }

        return this.channel;
    }

    open(): void {
        const url = assertSocketUrl('grpc', this.url);

        if (this.current !== 'idle') {
            throw new WsClientError('open', this.current);
        }

        this.setState('connecting');
        void this.dial(url.href);
    }

    /** A message goes on a call, never on the connection. */
    send(): void {
        throw new WsClientError('send', this.current);
    }

    close(): void {
        this.farewells[this.current]?.();
    }

    check(): void {
        void this.channel?.check();
    }

    /** A channel that fell is left to the calls it still carries: a GOAWAY lets them finish. */
    dispose(): void {
        const open = this.current === 'open' || this.current === 'closing';

        this.current = 'closed';
        this.dialing.abort();

        if (open) {
            void this.channel?.close();
        }
    }

    private async dial(url: string): Promise<void> {
        try {
            const options = dialledGrpcConnection(url, this.options);
            const channel = await openGrpcChannel(
                { ...options, signal: this.dialing.signal },
                (state) => {
                    this.heard(state);
                },
            );

            this.arrivals[this.current]?.(channel);
        } catch (error) {
            this.failures[this.current]?.(grpcDialFailureOf(error));
        }
    }

    /** Only a drop is heard here: opening and closing are told by what asked for them. */
    private heard(state: ChannelState): void {
        if (state.kind !== 'down' || this.current !== 'open') {
            return;
        }

        const { reason, message } = state;

        this.broke(new GrpcDownError(reason, message));
        this.ended(CODE_OF_DOWN[reason], SAID_BY_SERVER.has(reason) ? message : '');
    }

    /** A client disposed while it said goodbye has nothing left to tell. */
    private goodbyeSaid(): void {
        if (this.current === 'closing') {
            this.ended(GOODBYE);
        }
    }

    private broke(error: Error): void {
        this.setState('error');
        this.events.onError(error);
    }

    private ended(code: number, reason = ''): void {
        this.setState('closed');
        this.events.onClose(code, reason);
    }

    private setState(state: WsClientState): void {
        this.current = state;
        this.events.onState(state);
    }
}
