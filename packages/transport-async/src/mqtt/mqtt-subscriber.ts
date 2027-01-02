import type { IClientSubscribeOptions, Packet } from 'mqtt';

import type { MessageQos } from '../client/message-delivery.js';
import { SubscriptionError } from '../client/subscription-error.js';
import type {
    OnGranted,
    Subscribed,
    Subscription,
    SubscriptionsChannel,
} from '../client/subscriptions-channel.js';
import { reasonWordsOf } from './mqtt-reason.js';
import type { MqttSession } from './mqtt-session.js';
import { assertSubscribable, assertUnsubscribable } from './mqtt-subscribe-rules.js';
import { packetsWrittenBy } from './packets-written-by.js';

type Suback = Extract<Packet, { cmd: 'suback' }>;
type Acknowledgement = Extract<Packet, { cmd: 'suback' | 'unsuback' }>;

type Answer<Value> = {
    resolve: (value: Value) => void;
    reject: (error: Error) => void;
};

function subscribeOptions({ mqtt = {} }: Subscription, version5: boolean): IClientSubscribeOptions {
    const { qos = 0, noLocal = false, retainAsPublished = false, retainHandling = 0 } = mqtt;

    if (!version5) {
        return { qos };
    }

    const { identifier } = mqtt;

    return {
        qos,
        nl: noLocal,
        rap: retainAsPublished,
        rh: retainHandling,
        ...(identifier === undefined ? {} : { properties: { subscriptionIdentifier: identifier } }),
    };
}

/** What a SUBACK or UNSUBACK that says no, or the lack of one, means. */
function failureOf(packet: Acknowledgement | undefined, error: Error): SubscriptionError {
    const code = [packet?.granted ?? []].flat()[0];

    if (typeof code !== 'number' || code < 0x80) {
        return new SubscriptionError('connection-lost', error.message);
    }

    return new SubscriptionError(
        'refused',
        reasonWordsOf(code, packet?.properties?.reasonString),
        code,
    );
}

/** The subscriptions of one connection: each call waits for the broker's own answer. */
export class MqttSubscriber implements SubscriptionsChannel {
    sessionResumed = false;
    private readonly waiting = new Set<(error: Error) => void>();
    /** Who hears the SUBACK of each SUBSCRIBE in flight, by packet id. */
    private readonly granting = new Map<number | undefined, OnGranted>();

    constructor(
        /** The session while the connection is open. */
        private readonly open: () => MqttSession | undefined,
        private readonly timeoutMs: number,
    ) {}

    subscribe(subscription: Subscription, onGranted?: OnGranted): Promise<Subscribed> {
        return this.ask((session, { resolve, reject }) => {
            assertSubscribable(session, subscription);

            const written = packetsWrittenBy(session.client, () => {
                session.client.subscribe(
                    subscription.destination,
                    subscribeOptions(subscription, session.version5),
                    (error, _, packet) => {
                        if (error) {
                            reject(failureOf(packet, error));

                            return;
                        }

                        resolve({ mqtt: { qos: packet?.granted[0] as MessageQos } });
                    },
                );
            });
            const messageId = written.find(({ cmd }) => cmd === 'subscribe')?.messageId;

            if (onGranted !== undefined && messageId !== undefined) {
                this.granting.set(messageId, onGranted);
            }
        });
    }

    /**
     * The SUBACK of a SUBSCRIBE written here, as it is read: the library answers by a promise, which
     * settles behind every message that came with it. A refusal is told by the promise alone.
     */
    granted({ messageId, granted }: Suback): void {
        const onGranted = this.granting.get(messageId);
        const [code] = granted;

        this.granting.delete(messageId);

        if (typeof code === 'number' && code < 0x80) {
            onGranted?.({ mqtt: { qos: code as MessageQos } });
        }
    }

    unsubscribe(destination: string): Promise<void> {
        return this.ask((session, { resolve, reject }) => {
            assertUnsubscribable(session, destination);
            session.client.unsubscribe(destination, {}, (error, packet) => {
                if (error) {
                    reject(failureOf(packet as Acknowledgement | undefined, error));

                    return;
                }

                resolve();
            });
        });
    }

    /** The line went: nobody knows what the broker did with what it had not answered. */
    dropped(): void {
        this.granting.clear();

        for (const abandon of [...this.waiting]) {
            abandon(new SubscriptionError('connection-lost', 'the line went before the answer'));
        }
    }

    private ask<Value>(run: (session: MqttSession, answer: Answer<Value>) => void): Promise<Value> {
        return new Promise((resolve, reject) => {
            const session = this.open();
            const timer = setTimeout(() => {
                abandon(new SubscriptionError('timeout', 'the broker did not answer in time'));
            }, this.timeoutMs);
            const settle = (): void => {
                clearTimeout(timer);
                this.waiting.delete(abandon);
            };

            const abandon = (error: Error): void => {
                settle();
                reject(error);
            };

            this.waiting.add(abandon);

            if (session === undefined) {
                abandon(new SubscriptionError('connection-lost', 'the connection is not open'));

                return;
            }

            try {
                run(session, {
                    resolve: (value) => {
                        settle();
                        resolve(value);
                    },
                    reject: abandon,
                });
            } catch (error) {
                abandon(error as Error);
            }
        });
    }
}
