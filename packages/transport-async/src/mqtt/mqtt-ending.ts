import { HEARD_MS } from '../client/cut-unless-hung-up.js';
import { KeepaliveExpiredError } from '../client/keepalive-expired-error.js';
import { LineCheck } from '../client/line-check.js';
import { mqttAskedLine } from './mqtt-asked-line.js';
import { MqttError } from './mqtt-error.js';
import { DISCONNECT_TOO_LARGE, FAREWELL_MS, TOO_LARGE } from './mqtt-goodbye.js';
import type { MqttSession } from './mqtt-session.js';

/** A goodbye of this side: the normal disconnection of MQTT. */
const NORMAL = 0;

/** A line that went with no DISCONNECT. Not a code of MQTT, which has none for it. */
const DROPPED = 1006;

/**
 * How one connection comes to its end: what failed first, what the broker said of it, whether it
 * was asked for, and the clocks that end it when nothing else does.
 */
export class MqttEnding {
    asked = false;
    private said: { code: number; reason: string } | undefined;
    private failure: Error | undefined;
    private deadline: ReturnType<typeof setTimeout> | undefined;
    private farewell: ReturnType<typeof setTimeout> | undefined;
    private heard: ReturnType<typeof setTimeout> | undefined;
    private readonly lineCheck = new LineCheck();

    constructor(private readonly finish: () => void) {}

    /** What the broker said, or how the line went when it said nothing. */
    get closure(): { code: number; reason: string } {
        return this.said ?? { code: this.asked ? NORMAL : DROPPED, reason: '' };
    }

    /** The first failure is the reason; what follows it is its consequence. */
    because(error: Error): void {
        this.failure ??= error;
    }

    /** The line went while the CONNECT waited: said only when nothing else explains it. */
    unanswered(): void {
        // A 3.1.1 broker does this with bad credentials, and so does a port that is no broker's.
        this.because(
            new MqttError(
                'unanswered',
                'the broker closed the connection before answering the CONNECT',
            ),
        );
    }

    by(closure: { code: number; reason: string }, error: Error): void {
        this.said = closure;
        this.because(error);
    }

    /** The failure to say; an end that was asked for has none. */
    toSay(): Error | undefined {
        return this.asked ? undefined : this.failure;
    }

    /** Fails the opening when the broker does not answer in time. */
    expectGreeting(waitMs: number): void {
        this.deadline = setTimeout(() => {
            this.because(new Error('Opening handshake has timed out'));
            this.finish();
        }, waitMs);
    }

    greeted(): void {
        clearTimeout(this.deadline);
    }

    /** Asks the broker with a PINGREQ whether it is still there; silence ends the connection. */
    check(session: MqttSession | undefined): void {
        if (session === undefined) {
            return;
        }

        this.lineCheck.ask(mqttAskedLine(session), undefined, () => {
            this.because(new KeepaliveExpiredError());
            this.finish();
        });
    }

    within(ms: number): void {
        this.farewell = setTimeout(this.finish, ms);
    }

    /** Writes the goodbye and gives the broker a moment to hang up before this side does. */
    hangUp(session: MqttSession | undefined, goodbye: Buffer): void {
        session?.line.farewell(goodbye);
        this.heard = setTimeout(() => {
            session?.line.end();
        }, HEARD_MS);
        this.within(FAREWELL_MS);
    }

    /**
     * What the line found wrong. A socket that failed closes by itself; bytes that cannot be
     * read on end the connection here, and an MQTT 5 broker is told of a packet past the cap.
     */
    fault(error: Error, session: MqttSession | undefined): void {
        this.because(error);

        if (!(error instanceof MqttError)) {
            return;
        }

        if (error.reason !== 'too-large') {
            this.finish();

            return;
        }

        this.said = { code: TOO_LARGE, reason: error.message };

        if (session?.version5 === true) {
            this.hangUp(session, DISCONNECT_TOO_LARGE);
        } else {
            this.finish();
        }
    }

    stop(): void {
        this.lineCheck.cancel();
        clearTimeout(this.deadline);
        clearTimeout(this.farewell);
        clearTimeout(this.heard);
    }
}
