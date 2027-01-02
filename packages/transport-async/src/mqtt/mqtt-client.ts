import { assertUsableCertificate } from '../client/assert-usable-certificate.js';
import type { AsyncClient, AsyncClientEvents, AsyncClientSend } from '../client/async-client.js';
import { DEFAULT_HANDSHAKE_TIMEOUT_MS } from '../client/client-network.js';
import type { SubscriptionsChannel } from '../client/subscriptions-channel.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { WsClientState } from '../client/ws-client-state.js';
import { assertSocketUrl } from '../url/assert-socket-url.js';
import { attemptSession } from './mqtt-attempt.js';
import { connectedNotice } from './mqtt-connected-notice.js';
import type { MqttClientOptions } from './mqtt-client-options.js';
import { assertMqttSettings } from './mqtt-connect-options.js';
import { MqttEnding } from './mqtt-ending.js';
import { DISCONNECT } from './mqtt-goodbye.js';
import type { BrokerEnd } from './mqtt-inbound.js';
import { listenToBroker, type BrokerHearing } from './mqtt-listen.js';
import type { MqttSession } from './mqtt-session.js';
import { MqttSessionMemory } from './mqtt-session-memory.js';
import { MqttTraffic } from './mqtt-traffic.js';

/**
 * One MQTT connection, 3.1.1 or 5. Nothing of it is reported that the broker did not confirm:
 * `open` is an accepted CONNACK, a subscription is its SUBACK, and a message of QoS 1 or 2 is
 * delivered when it is answered. The library neither retries nor queues: the manager does the
 * first and nothing does the second.
 */
export class MqttClient implements AsyncClient {
    readonly subscriptions: SubscriptionsChannel;
    readonly memory: MqttSessionMemory;
    private readonly traffic: MqttTraffic;
    private readonly ending: MqttEnding;
    private readonly abort = new AbortController();
    private current: WsClientState = 'idle';
    private session: MqttSession | undefined;
    private ended = false;

    constructor(
        private readonly url: string,
        private readonly events: AsyncClientEvents,
        private readonly options: MqttClientOptions = {},
    ) {
        const wait = options.answerTimeoutMs ?? this.handshakeMs();

        this.memory = options.memory ?? new MqttSessionMemory();
        this.traffic = new MqttTraffic(events, {
            open: () => this.openSession(),
            answerTimeoutMs: wait,
            memory: this.memory,
            fail: this.fail.bind(this),
        });
        this.ending = new MqttEnding(() => {
            this.finish();
        });
        this.subscriptions = this.traffic.subscriber;
    }

    /** `closing` from the goodbye on, that of a packet past the cap included. */
    get state(): WsClientState {
        return this.session?.line.parted === true ? 'closing' : this.current;
    }

    open(): void {
        const target = assertSocketUrl('mqtt', this.url);

        if (this.current !== 'idle') {
            throw new WsClientError('open', this.current);
        }

        assertMqttSettings(this.options.mqtt ?? {});
        assertUsableCertificate(target, this.options.tls);
        this.setState('connecting');
        this.ending.expectGreeting(this.handshakeMs());
        this.connect(target).catch((error: unknown) => {
            this.fail(error as Error);
        });
    }

    send(data: string | Uint8Array, send: AsyncClientSend = {}): void {
        if (this.state !== 'open' || !this.session?.client.connected) {
            throw new WsClientError('send', this.state);
        }

        this.traffic.publisher.publish(this.session, data, send);
    }

    /** Asks the broker with a PINGREQ; silence drops the connection as the keepalive would. */
    check(): void {
        this.ending.check(this.openSession());
    }

    /** Says goodbye, so the broker drops the will, and lets go once it hangs up. */
    close(): void {
        if (this.current !== 'open' && this.current !== 'connecting') {
            return;
        }

        this.ending.asked = true;
        this.setState('closing');

        // Past the dial the CONNECT is on its way: a broker that takes it has to hear the
        // goodbye too, or it publishes the will.
        if (this.session !== undefined) {
            this.ending.hangUp(this.session, DISCONNECT);

            return;
        }

        this.abort.abort();
        this.ending.within(0);
    }

    /**
     * Says nothing more from this moment. The broker still hears the goodbye: the connection was
     * dropped on purpose — the app quit, another took its id — and its will is not for that.
     */
    dispose(): void {
        if (!this.ended) {
            this.session?.line.leave(DISCONNECT);
            this.release();
            this.traffic.discard();
        }

        this.current = 'closed';
    }

    private openSession(): MqttSession | undefined {
        if (this.state !== 'open') {
            return undefined;
        }

        return this.session;
    }

    private handshakeMs(): number {
        return this.options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS;
    }

    private async connect(url: URL): Promise<void> {
        const session = await attemptSession({
            url,
            options: this.options,
            waitMs: this.handshakeMs(),
            signal: this.abort.signal,
            onFailure: (error) => {
                this.ending.fault(error, this.session);
            },
        });

        if (session === undefined || this.ended) {
            session?.line.destroy();

            return;
        }

        this.session = session;
        listenToBroker(session.client, this.hearing(session));
        session.client.connect();
    }

    private hearing({ client }: MqttSession): BrokerHearing {
        return {
            ...this.traffic.hearing(client),
            refused: (end) => {
                this.ending.by(end, end.error);
            },
            opened: () => {
                this.opened(client);
            },
            dismissed: (end) => {
                this.dismissed(end);
            },
            failed: (error) => {
                this.fail(error);
            },
            closed: () => {
                this.finish();
            },
        };
    }

    private dismissed({ code, reason, error }: BrokerEnd): void {
        if (this.ended) {
            return;
        }

        this.ending.by({ code, reason }, error);
        this.events.onNotice?.({ kind: 'disconnected', reasonCode: code, reason });
        this.finish();
    }

    private opened(client: MqttSession['client']): void {
        const { sessionResumed } = this.traffic.subscriber;

        if (this.ended || this.ending.asked) {
            return;
        }

        this.ending.greeted();
        this.setState('open');
        this.events.onNotice?.(
            connectedNotice(client, this.options.mqtt?.clientId, sessionResumed),
        );
        this.traffic.inbox.open();
    }

    private fail(error: Error): void {
        this.ending.because(error);
        this.finish();
    }

    private release(): void {
        this.ended = true;
        this.ending.stop();
        this.abort.abort();

        if (this.session !== undefined) {
            // A CONNACK already read must not start a beat on a client that is gone.
            this.session.client.disconnected = true;
            this.session.line.destroy();
        }
    }

    private finish(): void {
        if (this.ended) {
            return;
        }

        const opening = this.current === 'connecting';

        if (opening) {
            this.ending.unanswered();
        }

        this.release();
        this.report(opening);
        this.traffic.dropped();
        this.setState('closed');
        this.events.onClose(this.ending.closure.code, this.ending.closure.reason);
    }

    private report(opening: boolean): void {
        const failure = this.ending.toSay();

        if (failure === undefined) {
            return;
        }

        if (opening) {
            this.setState('error');
        }

        this.events.onError(failure);
    }

    private setState(next: WsClientState): void {
        this.current = next;
        this.events.onState(next);
    }
}
