import type { AsyncClient, AsyncClientEvents, AsyncClientSend } from '../client/async-client.js';
import { DEFAULT_HANDSHAKE_TIMEOUT_MS } from '../client/client-network.js';
import type { SubscriptionsChannel } from '../client/subscriptions-channel.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { WsClientState } from '../client/ws-client-state.js';
import { assertSocketUrl } from '../url/assert-socket-url.js';
import { StompChannel } from './stomp-channel.js';
import { sayStompGoodbye, STOMP_LEAVING } from './stomp-farewell.js';
import type { StompClientOptions } from './stomp-client-options.js';
import { STOMP_CREDENTIALS_CLOSE } from './stomp-fatal-close.js';
import type { StompFrame } from './stomp-frame.js';
import { connectFrameOf } from './stomp-greeting.js';
import type { StompOperations } from './stomp-operations.js';
import { StompProtocolError } from './stomp-protocol-error.js';
import { reactionsOf, UNAWAITED_FRAME } from './stomp-reactions.js';
import { refusalMessage, refusalOf, refusesCredentials } from './stomp-refusal.js';
import { StompTraffic } from './stomp-traffic.js';

/** How long a server that sent ERROR has to hang up by itself: its words are all there is. */
const HANG_UP_MS = 300;

/**
 * A STOMP connection: it sends CONNECT and reports itself open only once the server answers
 * CONNECTED, so an open one is one the server accepted. An ERROR is told with what it said, and a
 * close says goodbye with a receipt. It answers no message and retries nothing by itself.
 */
export class StompClient implements AsyncClient {
    readonly subscriptions: SubscriptionsChannel;
    readonly stomp: StompOperations;
    private readonly traffic: StompTraffic;
    private current: WsClientState = 'idle';
    private channel: StompChannel | undefined;
    /** The one wait in hand: for CONNECTED, for the goodbye, or for a server that sent ERROR. */
    private wait: ReturnType<typeof setTimeout> | undefined;
    /** What the ERROR that ended the connection is told as with its close. */
    private refusal: { code: number | undefined; reason: string } | undefined;

    private readonly reactions = reactionsOf({
        greeted: (frame) => {
            this.greeted(frame);
        },
        refused: (frame) => {
            this.refused(frame);
        },
        answered: (frame) => {
            this.traffic.outbound.receipts.answer(frame);
        },
        arrived: (frame) => {
            this.traffic.arrived(frame);
        },
    });

    /** What a close does, by the state it is asked in; a state not here is already on its way out. */
    private readonly farewells: Partial<Record<WsClientState, () => void>> = {
        connecting: () => {
            this.stopClocks();
            this.setState('closing');
            this.channel?.drop();
        },
        open: () => {
            this.stopClocks();
            this.setState('closing');
            this.wait = sayStompGoodbye(this.channel, this.traffic);
        },
    };

    constructor(
        private readonly url: string,
        private readonly events: AsyncClientEvents,
        private readonly options: StompClientOptions = {},
    ) {
        this.traffic = new StompTraffic(
            events,
            () => this.openChannel(),
            options.answerTimeoutMs ?? this.handshakeMs(),
        );
        this.subscriptions = this.traffic.subscriber;
        this.stomp = this.traffic.settling;
    }

    get state(): WsClientState {
        return this.current;
    }

    open(): void {
        const url = assertSocketUrl('stomp', this.url);

        if (this.current !== 'idle') {
            throw new WsClientError('open', this.current);
        }

        this.setState('connecting');

        try {
            this.dial(url);
        } catch (error) {
            this.stopClocks();
            this.setState('closed');
            throw error;
        }
    }

    /** The event of a send is its destination. */
    send(data: string | Uint8Array, send: AsyncClientSend = {}): void {
        if (this.current !== 'open') {
            throw new WsClientError('send', this.current);
        }

        this.traffic.publisher.publish(data, send);
    }

    close(): void {
        this.farewells[this.current]?.();
    }

    check(): void {
        this.openChannel()?.check();
    }

    dispose(): void {
        this.stopClocks();

        if (this.current === 'open') {
            this.channel?.write(STOMP_LEAVING);
        }

        this.channel?.dispose();
        this.current = 'closed';
        this.traffic.lost();
    }

    private dial(url: URL): void {
        const connect = connectFrameOf(url, this.options.greeting ?? {});

        this.wait = setTimeout(() => {
            this.fail(new Error('Opening handshake has timed out'));
        }, this.handshakeMs());
        this.channel = new StompChannel(url, connect, this.options, {
            onFrame: (frame) => {
                this.react(frame);
            },
            onError: (error) => {
                this.broke(error);
            },
            onFault: (error) => {
                this.fail(error);
            },
            onClose: (code, reason) => {
                this.ended(code, reason);
            },
        });
    }

    private openChannel(): StompChannel | undefined {
        if (this.current !== 'open') {
            return undefined;
        }

        return this.channel;
    }

    private handshakeMs(): number {
        return this.options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS;
    }

    private react(frame: StompFrame): void {
        const reaction = this.reactions[this.current]?.[frame.command];

        if (reaction !== undefined) {
            reaction(frame);

            return;
        }

        const reason = UNAWAITED_FRAME[this.current];

        if (reason !== undefined) {
            throw new StompProtocolError(reason, `an unexpected ${frame.command} frame`);
        }
    }

    private greeted(frame: StompFrame): void {
        this.channel?.agree(frame);
        clearTimeout(this.wait);
        this.setState('open');
    }

    /**
     * The server hangs up after an ERROR, so its close is waited for and told with the words of
     * the frame; one that stays, as RabbitMQ does, is cut.
     */
    private refused(frame: StompFrame): void {
        const error = refusalOf(frame);
        const greeting = this.current === 'connecting';

        this.refusal = {
            code: greeting && refusesCredentials(error) ? STOMP_CREDENTIALS_CLOSE : undefined,
            reason: error.summary,
        };

        // Once open, the frame is part of the conversation; before, the refused open says it.
        if (!greeting) {
            this.events.onMessage(refusalMessage(error));
        }

        this.traffic.refused(frame, error);

        this.stopClocks();
        this.setState('error');
        this.events.onError(error);
        this.wait = setTimeout(() => {
            this.channel?.drop();
        }, HANG_UP_MS);
    }

    /** A failure found on this side: told, and the line cut. */
    private fail(error: Error): void {
        this.stopClocks();
        this.broke(error);
        this.channel?.drop();
    }

    /** One failure is told, and none once the connection is on its way out. */
    private broke(error: Error): void {
        if (this.current !== 'connecting' && this.current !== 'open') {
            return;
        }

        this.setState('error');
        this.events.onError(error);
    }

    private ended(code: number, reason: string): void {
        // A server that hangs up on a CONNECT it never answered has said nothing to show.
        if (this.current === 'connecting') {
            this.broke(
                new StompProtocolError('unanswered', 'the connection closed before CONNECTED'),
            );
        }

        this.stopClocks();
        this.traffic.lost();
        this.setState('closed');
        this.events.onClose(this.refusal?.code ?? code, this.refusal?.reason ?? reason);
    }

    private stopClocks(): void {
        clearTimeout(this.wait);
        this.channel?.stopBeating();
    }

    private setState(state: WsClientState): void {
        this.current = state;
        this.events.onState(state);
    }
}
