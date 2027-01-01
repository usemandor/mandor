import type { AsyncClient, AsyncClientEvents } from '../client/async-client.js';
import { DEFAULT_HANDSHAKE_TIMEOUT_MS } from '../client/client-network.js';
import { CLOSE_ANSWER_MS, type WsClientOptions } from '../client/dial-options-of.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { WsClientState } from '../client/ws-client-state.js';
import { assertSocketUrl } from '../url/assert-socket-url.js';
import { StompChannel } from './stomp-channel.js';
import { STOMP_CREDENTIALS_CLOSE } from './stomp-fatal-close.js';
import type { StompFrame } from './stomp-frame.js';
import { connectFrameOf, type StompGreeting } from './stomp-greeting.js';
import { StompProtocolError } from './stomp-protocol-error.js';
import { StompReceipts } from './stomp-receipts.js';
import { refusalOf, refusesCredentials } from './stomp-refusal.js';

export type StompClientOptions = WsClientOptions & { greeting?: StompGreeting | undefined };

type Reactions = Partial<Record<string, (frame: StompFrame) => void>>;

/** Where a frame nobody waits for breaks the protocol; past the goodbye it is only late. */
const STRICT: ReadonlySet<WsClientState> = new Set(['connecting', 'open']);

/**
 * A STOMP connection: it sends CONNECT and reports itself open only once the server answers
 * CONNECTED, so an open one is one the server accepted. An ERROR is told with what it said, and a
 * close says goodbye with a receipt.
 */
export class StompClient implements AsyncClient {
    private current: WsClientState = 'idle';
    private channel: StompChannel | undefined;
    private readonly receipts = new StompReceipts();
    /** The one wait in hand: for CONNECTED, for the goodbye, or for a server that sent ERROR. */
    private wait: ReturnType<typeof setTimeout> | undefined;
    /** What the ERROR that ended the connection is told as with its close. */
    private refusal: { code: number | undefined; reason: string } | undefined;

    /** What each frame of the server does, by the state it arrives in. */
    private readonly reactions: Partial<Record<WsClientState, Reactions>> = {
        connecting: {
            CONNECTED: (frame) => {
                this.greeted(frame);
            },
            ERROR: (frame) => {
                this.refused(frame);
            },
        },
        open: {
            ERROR: (frame) => {
                this.refused(frame);
            },
            RECEIPT: (frame) => {
                this.receipts.answer(frame);
            },
        },
        closing: {
            // A server may answer the goodbye itself with an ERROR: that is still told.
            ERROR: (frame) => {
                this.refused(frame);
            },
            RECEIPT: (frame) => {
                this.receipts.answer(frame);
            },
        },
    };

    /** What a close does, by the state it is asked in; a state not here is already on its way out. */
    private readonly farewells: Partial<Record<WsClientState, () => void>> = {
        connecting: () => {
            this.stopClocks();
            this.setState('closing');
            this.channel?.drop();
        },
        open: () => {
            this.sayGoodbye();
        },
    };

    constructor(
        private readonly url: string,
        private readonly events: AsyncClientEvents,
        private readonly options: StompClientOptions = {},
    ) {}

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

    /** A SEND frame needs a destination, and this client takes none yet. */
    send(): void {
        throw new StompProtocolError('protocol', 'a message needs a destination');
    }

    close(): void {
        this.farewells[this.current]?.();
    }

    dispose(): void {
        this.stopClocks();
        this.receipts.clear();
        this.channel?.dispose();
        this.current = 'closed';
    }

    private dial(url: URL): void {
        const connect = connectFrameOf(url, this.options.greeting ?? {});

        this.wait = setTimeout(() => {
            this.fail(new Error('Opening handshake has timed out'));
        }, this.options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS);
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

    private react(frame: StompFrame): void {
        const reaction = this.reactions[this.current]?.[frame.command];

        if (reaction !== undefined) {
            reaction(frame);

            return;
        }

        if (STRICT.has(this.current)) {
            throw new StompProtocolError('protocol', `an unexpected ${frame.command} frame`);
        }
    }

    private greeted(frame: StompFrame): void {
        this.channel?.agree(frame);
        clearTimeout(this.wait);
        this.setState('open');
    }

    /**
     * The server hangs up after an ERROR, so its close is waited for and told with the words of
     * the frame; one that stays is cut.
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
            this.events.onMessage({ kind: 'text', data: error.answer, event: 'ERROR' });
        }

        this.stopClocks();
        this.setState('error');
        this.events.onError(error);
        this.wait = setTimeout(() => {
            this.channel?.drop();
        }, CLOSE_ANSWER_MS);
    }

    private sayGoodbye(): void {
        const receipt = this.receipts.ask(() => {
            this.channel?.close();
        });

        this.stopClocks();
        this.setState('closing');
        this.channel?.write({
            command: 'DISCONNECT',
            headers: [['receipt', receipt]],
            body: new Uint8Array(),
        });
        // A receipt that never comes does not hold the line.
        this.wait = setTimeout(() => {
            this.channel?.close();
        }, CLOSE_ANSWER_MS);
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
                new StompProtocolError('protocol', 'the connection closed before CONNECTED'),
            );
        }

        this.stopClocks();
        this.receipts.clear();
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
