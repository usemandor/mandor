import {
    startKeepalive,
    type KeepaliveSettings,
    type KeepaliveSocket,
} from '../client/keepalive-watchdog.js';
import { LineCheck } from '../client/line-check.js';
import type { WsClient } from '../client/ws-client.js';
import type { GraphqlEvent } from './graphql-protocol.js';

/** What of a GraphQL socket is watched, and how its ping is written. */
export type WatchedGraphql = {
    ws: Pick<WsClient, 'beat' | 'check' | 'received' | 'writable'>;
    /** Writes the ping of the keepalive, which the timeline is told of. */
    say: (ping: string) => void;
    /** Writes the ping of a check, which is no news to the timeline. */
    write: (ping: string) => void;
    onDead: () => void;
};

/**
 * Finds a GraphQL socket that stopped answering: with the ping of its protocol where it has one,
 * and with the websocket's own where it has none, as the old protocol does not.
 */
export class GraphqlWatch {
    private stopKeepalive: (() => void) | undefined;
    private pongListener: (() => void) | undefined;
    private readonly lineCheck = new LineCheck();
    /** Settles the check in flight; set while its pong is still to be read. */
    private answered: (() => void) | undefined;

    constructor(private readonly watched: WatchedGraphql) {}

    beat(ping: string | undefined, settings: KeepaliveSettings): void {
        if (ping === undefined) {
            this.watched.ws.beat(settings);

            return;
        }

        this.stopKeepalive = startKeepalive(this.pinger(ping), settings, this.watched.onDead);
    }

    ask(ping: string | undefined, timeoutMs: number | undefined): void {
        const { ws, write, onDead } = this.watched;

        if (ping === undefined) {
            ws.check();

            return;
        }

        const line = {
            ping: (answered: () => void) => {
                this.answered = answered;

                if (ws.writable) {
                    write(ping);
                }
            },
            received: () => ws.received(),
        };

        this.lineCheck.ask(line, timeoutMs, () => {
            this.answered = undefined;
            onDead();
        });
    }

    /**
     * Hears the frame read, and answers whether it is the pong a check waits for: neither that
     * one nor its ping shows in the timeline, so a healthy connection shows nothing new.
     */
    takes(event: GraphqlEvent | undefined): boolean {
        const { answered } = this;

        if (event?.kind !== 'pong') {
            return false;
        }

        this.pongListener?.();
        this.answered = undefined;
        answered?.();

        return answered !== undefined;
    }

    stop(): void {
        this.answered = undefined;
        this.lineCheck.cancel();
        this.stopKeepalive?.();
        this.stopKeepalive = undefined;
    }

    /** The line as the watchdog sees it: a ping that goes out as a frame, and its pong. */
    private pinger(ping: string): KeepaliveSocket {
        return {
            ping: () => {
                this.watched.say(ping);
            },
            on: (_event, listener) => {
                this.pongListener = listener;
            },
            off: () => {
                this.pongListener = undefined;
            },
            received: () => this.watched.ws.received(),
        };
    }
}
