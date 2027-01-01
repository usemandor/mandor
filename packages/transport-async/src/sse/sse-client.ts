import type { Readable } from 'node:stream';

import type { Dispatcher } from 'undici';

import type { AsyncClient, AsyncClientEvents, Resumption } from '../client/async-client.js';
import { DEFAULT_HANDSHAKE_TIMEOUT_MS } from '../client/client-network.js';
import type { WsClientOptions } from '../client/dial-options-of.js';
import { KeepaliveExpiredError } from '../client/keepalive-expired-error.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { WsClientState } from '../client/ws-client-state.js';
import { assertSocketUrl } from '../url/assert-socket-url.js';
import { sseRefusalOf } from './sse-answer.js';
import { dialSse, type SseDial } from './sse-dial.js';
import { SseParser } from './sse-parser.js';
import type { SseRefusedError } from './sse-refused-error.js';
import { SseSendError } from './sse-send-error.js';

/** The cap of one event when the connection names none: the one a websocket puts on a frame. */
const MAXIMUM_EVENT_BYTES = 100 * 1024 * 1024;

/** The answer of a server that asks not to be dialed again. */
const NO_CONTENT = 204;

type Timer = ReturnType<typeof setTimeout>;

/**
 * One stream of server-sent events. It is open once the server answered with a stream, and
 * closed once the socket is down; the code of its close is the status the server answered, zero
 * when none did. It never dials again by itself: that is the manager's, fed by `resumption`.
 */
export class SseClient implements AsyncClient {
    private current: WsClientState = 'idle';
    private dial: SseDial | undefined;
    private status = 0;
    /** The socket is being taken down: nothing it still says is heard. */
    private ended = false;
    private deadline: Timer | undefined;
    private silence: Timer | undefined;
    private readonly parser: SseParser;

    constructor(
        private readonly url: string,
        private readonly events: AsyncClientEvents,
        private readonly options: WsClientOptions = {},
        resumption?: Resumption,
    ) {
        this.parser = new SseParser(
            (event) => {
                // One chunk may carry many events, and hearing one may close the stream.
                if (!this.ended) {
                    this.events.onMessage({ kind: 'text', ...event });
                }
            },
            options.maximumPayloadBytes ?? MAXIMUM_EVENT_BYTES,
            resumption,
        );
    }

    get state(): WsClientState {
        return this.current;
    }

    get resumption(): Resumption {
        const { lastEventId, retryMs } = this.parser;

        return { lastEventId, retryMs };
    }

    open(): void {
        const url = assertSocketUrl('sse', this.url);

        if (this.current !== 'idle') {
            throw new WsClientError('open', this.current);
        }

        this.setState('connecting');

        try {
            this.dial = dialSse(url, this.options, this.parser.lastEventId);
        } catch (error) {
            this.setState('closed');
            throw error;
        }

        this.deadline = setTimeout(() => {
            this.fail(new Error('Opening handshake has timed out'));
        }, this.options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS);

        void this.listen(this.dial);
    }

    send(): void {
        throw new SseSendError();
    }

    close(): void {
        if (this.current !== 'open' && this.current !== 'connecting') {
            return;
        }

        this.setState('closing');
        this.finish();
    }

    dispose(): void {
        this.ended = true;
        this.stopClocks();
        void this.dial?.hangUp();
        this.current = 'closed';
    }

    private async listen(dial: SseDial): Promise<void> {
        try {
            await this.hear(await dial.response);
        } catch (error) {
            this.fail(error as Error);
        }
    }

    private async hear({ statusCode, ...response }: Dispatcher.ResponseData): Promise<void> {
        clearTimeout(this.deadline);
        // Heard from the start: a cut that finds no listener would take the process down.
        response.body.on('error', () => undefined);
        this.status = statusCode;

        const refusal = await sseRefusalOf({ statusCode, ...response });

        // Closed or given up on while the answer was read.
        if (this.ended) {
            return;
        }

        if (refusal === undefined) {
            this.stream(response.body);

            return;
        }

        this.refuse(refusal);
    }

    private refuse(refusal: SseRefusedError): void {
        if (this.status !== NO_CONTENT) {
            this.fail(refusal);

            return;
        }

        // The server asked to be left alone: the socket is closed, not in error.
        this.events.onError(refusal);
        this.finish();
    }

    private stream(body: Readable): void {
        body.on('data', (chunk: Buffer) => {
            this.take(chunk);
        });
        body.on('end', () => {
            this.finish();
        });
        body.on('error', (error) => {
            this.fail(error);
        });
        this.watchSilence();
        this.setState('open');
    }

    private take(chunk: Buffer): void {
        this.silence?.refresh();

        try {
            this.parser.push(chunk);
        } catch (error) {
            this.fail(error as Error);
        }
    }

    /**
     * The stream has no ping: with a keepalive, a line that brought nothing for a beat and its
     * answer is taken as dead. Any byte counts, a comment of the server as much as an event.
     */
    private watchSilence(): void {
        const { keepalive } = this.options;

        if (keepalive === undefined) {
            return;
        }

        this.silence = setTimeout(() => {
            this.fail(new KeepaliveExpiredError());
        }, keepalive.intervalMs + keepalive.pongTimeoutMs);
    }

    /** Why the attempt or the stream ended, told once; a socket that never opened is in error. */
    private fail(error: Error): void {
        if (this.ended) {
            return;
        }

        if (this.current === 'connecting') {
            this.setState('error');
        }

        this.events.onError(error);
        this.finish();
    }

    /** Takes the socket down, and says it is closed once it is. */
    private finish(): void {
        if (this.ended) {
            return;
        }

        this.ended = true;
        this.stopClocks();
        // Dialed before any of the ways here could be taken.
        void this.dial?.hangUp().then(() => {
            if (this.current === 'closed') {
                return;
            }

            this.setState('closed');
            this.events.onClose(this.status, '');
        });
    }

    private stopClocks(): void {
        clearTimeout(this.deadline);
        clearTimeout(this.silence);
    }

    private setState(state: WsClientState): void {
        this.current = state;
        this.events.onState(state);
    }
}
