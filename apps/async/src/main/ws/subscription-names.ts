import type { ActivityRecord, WsSubscriptionState } from '@mandor/ipc';
import type { SocketSubscription } from '@mandor/runner';

/** The state of one subscription, when a frame of the timeline says one. */
function stateOf(
    { event, subscription, qos, reason, reasonCode }: ActivityRecord,
    written: ReadonlyMap<string, string> | undefined,
): WsSubscriptionState | undefined {
    if (subscription === undefined || event === undefined) {
        return undefined;
    }

    return {
        destination: written?.get(event) ?? event,
        filter: event,
        outcome: subscription,
        ...(qos === undefined ? {} : { qos }),
        ...(reason === undefined ? {} : { reason }),
        ...(reasonCode === undefined ? {} : { reasonCode }),
    };
}

/**
 * How each connection writes the filters its broker was asked for resolved: what the broker says
 * of one is told to the window by the words the connection has.
 */
export class SubscriptionNames {
    private readonly written = new Map<string, Map<string, string>>();

    /** A new socket starts from what it opens with. */
    opened(connectionId: string, subscriptions: readonly SocketSubscription[] = []): void {
        this.written.set(
            connectionId,
            new Map(subscriptions.map((each) => [each.destination, each.written])),
        );
    }

    asked(connectionId: string, { destination, written }: SocketSubscription): void {
        this.written.get(connectionId)?.set(destination, written);
    }

    /** The filter a connection writes as `written`, the way the broker knows it. */
    filterOf(connectionId: string, written: string): string {
        const found = [...(this.written.get(connectionId) ?? [])].find(
            ([, each]) => each === written,
        );

        return found?.[0] ?? written;
    }

    /** What the frames of a batch say of the subscriptions; no key when they say nothing. */
    statesOf(
        connectionId: string,
        records: readonly ActivityRecord[],
    ): { subscriptions?: WsSubscriptionState[] } {
        const names = this.written.get(connectionId);
        const subscriptions = records.flatMap((record) => stateOf(record, names) ?? []);

        return subscriptions.length === 0 ? {} : { subscriptions };
    }

    clear(): void {
        this.written.clear();
    }
}
