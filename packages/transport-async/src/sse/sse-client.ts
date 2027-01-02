import { EventStreamParser, EventTooLargeError, type Resumption } from '@mandor/event-stream';
import type { Readable, Transform } from 'node:stream';

import type { Dispatcher } from 'undici';

import type { AsyncClient, AsyncClientEvents } from '../client/async-client.js';
import { DEFAULT_HANDSHAKE_TIMEOUT_MS } from '../client/client-network.js';
import type { WsClientOptions } from '../client/dial-options-of.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { WsClientState } from '../client/ws-client-state.js';
import { assertSocketUrl } from '../url/assert-socket-url.js';
import { readArrived } from './read-arrived.js';
import { sseAnswerOf } from './sse-answer.js';
import { dialSse, type SseDial } from './sse-dial.js';
import { sseEndErrorOf } from './sse-line-error.js';
import type { SseRefusedError } from './sse-refused-error.js';
import { SseSendError } from './sse-send-error.js';
import { TOO_LARGE_CLOSE } from './too-large-close.js';

/** The cap of one event when the connection names none: the one a websocket puts on a frame. */
const MAXIMUM_EVENT_BYTES = 100 * 1024 * 1024;

/** The answer of a server that asks not to be dialed again. */
const NO_CONTENT = 204;

/** The close of a stream that broke, as a WebSocket says it of a line that went with no goodbye. */
const CUT = 1006;

type Timer = ReturnType<typeof setTimeout>;

/**
 * One stream of server-sent events. It is open once the server answered with a stream, and
 * closed once the socket is down; the code of its close is the status the server answered, zero
 * when none did, unless the stream was open and something broke it: an event past the limit closes
 * with its own code, which ends the tries. It never dials again by itself: that is the manager's,
 * fed by `resumption`.
 */
export class SseClient implements AsyncClient {
    private current: WsClientState = 'idle';
    private dial: SseDial | undefined;
    private status = 0;
    /** The socket is being taken down: nothing it still says is heard. */
    private ended = false;
    private deadline: Timer | undefined;
    private readonly parser: EventStreamParser;

    constructor(
        private readonly url: string,
        private readonly events: AsyncClientEvents,
        private readonly options: WsClientOptions = {},
        resumption?: Resumption,
    ) {
        this.parser = new EventStreamParser(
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

    get resumedAfter(): string | undefined {
        return this.dial?.resumedAfter;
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

    send(): never {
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
        clearTimeout(this.deadline);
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

        const answer = await sseAnswerOf({ statusCode, ...response });

        // Closed or given up on while the answer was read.
        if (this.ended) {
            return;
        }

        if ('decoders' in answer) {
            this.stream(response.body, answer.decoders);

            return;
        }

        this.refuse(answer.refusal);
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

    private stream(body: Readable, decoders: readonly Transform[]): void {
        readArrived(body, decoders, {
            data: (chunk) => {
                this.take(chunk);
            },
            end: (line, coding) => {
                this.stopped(sseEndErrorOf(line, coding));
            },
        });
        this.setState('open');
    }

    /** The stream is over: said as a failure when something ended it before its time. */
    private stopped(error: Error | undefined): void {
        if (error === undefined) {
            this.finish();

            return;
        }

        this.fail(error);
    }

    private take(chunk: Buffer): void {
        try {
            this.parser.push(chunk);
        } catch (error) {
            // Asked for after the same id, an event past the limit would only come again.
            const code = error instanceof EventTooLargeError ? TOO_LARGE_CLOSE : undefined;

            this.fail(error as Error, code);
        }
    }

    /** Why the attempt or the stream ended, told once; a socket that never opened is in error. */
    private fail(error: Error, code = this.failureCode()): void {
        if (this.ended) {
            return;
        }

        if (this.current === 'connecting') {
            this.setState('error');
        }

        this.events.onError(error);
        this.finish(code);
    }

    /** The status says how the stream was answered, and not that it ended before its time. */
    private failureCode(): number {
        if (this.current === 'open') {
            return CUT;
        }

        return this.status;
    }

    /** Takes the socket down, and says it is closed once it is. */
    private finish(code = this.status): void {
        if (this.ended) {
            return;
        }

        this.ended = true;
        clearTimeout(this.deadline);
        // Dialed before any of the ways here could be taken.
        void this.dial?.hangUp().then(() => {
            if (this.current === 'closed') {
                return;
            }

            this.setState('closed');
            this.events.onClose(code, '');
        });
    }

    private setState(state: WsClientState): void {
        this.current = state;
        this.events.onState(state);
    }
}
