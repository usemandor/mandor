import { KeepaliveExpiredError } from '../client/keepalive-expired-error.js';
import type { WsClientOptions } from '../client/dial-options-of.js';
import { ANSWER_WAIT_MS, LineCheck } from '../client/line-check.js';
import { encodeStompFrame, type OutgoingStompFrame } from './encode-stomp-frame.js';
import { readConnected } from './read-connected.js';
import { StompDecoder } from './stomp-decoder.js';
import type { StompFrame } from './stomp-frame.js';
import { BEAT, startStompBeats } from './stomp-heartbeat.js';
import { stompLineOf } from './stomp-line-of.js';
import type { StompLine } from './stomp-line.js';
import type { StompVersion } from './stomp-version.js';

export type StompChannelEvents = {
    onFrame: (frame: StompFrame) => void;
    /** What the line raised; its close follows by itself. */
    onError: (error: Error) => void;
    /** What was found on this side, in what arrived or in its absence. */
    onFault: (error: Error) => void;
    onClose: (code: number, reason: string) => void;
};

/** The largest frame taken when the connection says none: what `ws` takes for a message. */
const DEFAULT_MAXIMUM_BYTES = 100 * 1024 * 1024;

/**
 * The frames over a line: dialled with the CONNECT that opens it, read and written as the version
 * agreed says, and kept alive at the pace both sides agreed.
 */
export class StompChannel {
    private readonly line: StompLine;
    private readonly decoder: StompDecoder;
    private version: StompVersion | undefined;
    /** The version agreed, for what is asked of a connection the server has answered. */
    agreed: StompVersion = '1.0';
    private stopBeats: (() => void) | undefined;
    /** How often the server said it would write; 0 until it says, and when it will not. */
    private serverBeatMs = 0;
    private readonly lineCheck = new LineCheck();

    constructor(
        url: URL,
        private readonly connect: StompFrame,
        options: WsClientOptions,
        private readonly events: StompChannelEvents,
    ) {
        // Written before anything is dialled: what cannot travel is refused here.
        const greeting = encodeStompFrame(connect, undefined);

        this.decoder = new StompDecoder(options.maximumPayloadBytes ?? DEFAULT_MAXIMUM_BYTES);
        this.line = stompLineOf(
            url,
            {
                onOpen: () => {
                    this.line.write(greeting);
                },
                onBytes: (chunk) => {
                    this.hear(chunk);
                },
                onError: events.onError,
                onClose: events.onClose,
            },
            options,
        );
    }

    writable(): boolean {
        return this.line.writable();
    }

    /** `unsent` is called when the line goes without having taken the frame. */
    write(frame: OutgoingStompFrame, unsent?: () => void): void {
        this.line.write(encodeStompFrame(frame, this.version), unsent);
    }

    /** Takes what a CONNECTED frame agreed to: how frames are written from here, and the beats. */
    agree(connected: StompFrame): void {
        const { version, beats } = readConnected(this.connect, connected);

        this.version = version;
        this.agreed = version;
        this.serverBeatMs = beats.receiveMs;
        this.stopBeats = startStompBeats(this.line, beats, () => {
            this.events.onFault(new KeepaliveExpiredError());
        });
    }

    /**
     * Asks whether the server is still there. A websocket has its ping. A bare socket has only
     * the beat: writing one brings out a connection the server reset, and silence says something
     * only where the server promised to write, for which it gets one of its beats to do it.
     */
    check(): void {
        if (this.line.check !== undefined) {
            this.line.check();

            return;
        }

        if (this.serverBeatMs === 0) {
            this.line.write(BEAT);

            return;
        }

        const line = {
            ping: () => {
                this.line.write(BEAT);
            },
            received: () => this.line.received(),
        };

        this.lineCheck.ask(line, this.serverBeatMs + ANSWER_WAIT_MS, () => {
            this.events.onFault(new KeepaliveExpiredError());
        });
    }

    stopBeating(): void {
        this.lineCheck.cancel();
        this.stopBeats?.();
        this.stopBeats = undefined;
    }

    close(): void {
        this.line.close();
    }

    drop(): void {
        this.line.drop();
    }

    dispose(): void {
        this.stopBeating();
        this.line.dispose();
    }

    private hear(chunk: Uint8Array): void {
        try {
            this.decoder.push(chunk);
            this.readFrames();
        } catch (error) {
            this.events.onFault(error as Error);
        }
    }

    private readFrames(): void {
        let frame = this.decoder.next(this.version);

        while (frame !== undefined) {
            this.events.onFrame(frame);
            frame = this.decoder.next(this.version);
        }
    }
}
