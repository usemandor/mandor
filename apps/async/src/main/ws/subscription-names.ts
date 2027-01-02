import type { ActivityRecord, WsSubscriptionState } from '@mandor/ipc';
import type { SocketSubscription } from '@mandor/runner';
import type { SubscriptionEntry } from '@mandor/schema';

/**
 * What one line of a connection asks its broker for, and whether it still does. `entry` is the
 * line as the connection writes it. A line that is switched is replaced, never changed in place.
 */
type Line = { entry: SubscriptionEntry; filter: string; on: boolean };

/** The lines switched on, for a handshake resolved again, and what takes what they came to. */
export type RenewedLines = {
    entries: SubscriptionEntry[];
    /** The ones still as they were when this was read, each known by its new filter from now on. */
    settle: (resolved?: readonly SocketSubscription[]) => SocketSubscription[];
};

/** What a frame of the timeline says of a subscription, if it says anything. */
function saidOf({
    event,
    subscription,
    subscriptionId,
    qos,
    reason,
    reasonCode,
}: ActivityRecord): Omit<WsSubscriptionState, 'destination'> | undefined {
    if (subscription === undefined || event === undefined) {
        return undefined;
    }

    return {
        filter: event,
        outcome: subscription,
        ...(subscriptionId === undefined ? {} : { id: subscriptionId }),
        ...(qos === undefined ? {} : { qos }),
        ...(reason === undefined ? {} : { reason }),
        ...(reasonCode === undefined ? {} : { reasonCode }),
    };
}

/**
 * The lines a broker's word about a filter is for: the ones that ask for it, or the ones that did
 * when none does. A filter no line writes goes by itself.
 */
function linesOf(lines: ReadonlyMap<string, Line> | undefined, filter: string): string[] {
    const held = [...(lines ?? [])].filter(([, line]) => line.filter === filter);
    const on = held.filter(([, line]) => line.on);
    const told = on.length > 0 ? on : held;

    return told.length === 0 ? [filter] : told.map(([written]) => written);
}

/**
 * How each connection writes the filters its broker was asked for resolved. A broker holds one
 * subscription to a filter, however many lines write it or resolve to it: it ends with the last.
 */
export class SubscriptionNames {
    private readonly lines = new Map<string, Map<string, Line>>();

    /** A new socket starts from what it opens with, out of the lines the connection writes. */
    opened(
        connectionId: string,
        subscriptions: readonly SocketSubscription[] = [],
        entries: readonly SubscriptionEntry[] = [],
    ): void {
        const enabled = entries.filter((entry) => entry.enabled);
        const written = new Map(enabled.map((entry) => [entry.destination, entry]));
        const lines = subscriptions.map((each): [string, Line] => {
            const entry = written.get(each.written) ?? { destination: each.written, enabled: true };

            return [each.written, { entry, filter: each.destination, on: true }];
        });

        this.lines.set(connectionId, new Map(lines));
    }

    /** What a line asks for now; answers the filter it held before that no line asks for. */
    asked(
        connectionId: string,
        { destination, written }: SocketSubscription,
        entry: SubscriptionEntry,
    ): string | undefined {
        const lines = this.lines.get(connectionId);
        const before = lines?.get(written);

        lines?.set(written, { entry, filter: destination, on: true });

        if (before?.on !== true || this.wanted(connectionId, before.filter)) {
            return undefined;
        }

        return before.filter;
    }

    /** A line is switched off; answers the filter to end, none while another line asks for it. */
    dropped(connectionId: string, written: string): string | undefined {
        const lines = this.lines.get(connectionId);
        const line = lines?.get(written);
        const filter = line?.filter ?? written;

        if (line !== undefined) {
            lines?.set(written, { ...line, on: false });
        }

        return this.wanted(connectionId, filter) ? undefined : filter;
    }

    /** What a connection asks for now, to be resolved again before its socket comes back. */
    renewing(connectionId: string): RenewedLines {
        const lines = [...(this.lines.get(connectionId) ?? [])];
        const on = new Map(lines.filter(([, line]) => line.on));

        return {
            entries: [...on.values()].map(({ entry }) => ({ ...entry, enabled: true })),
            settle: (resolved = []) =>
                resolved.filter((each) => this.settled(connectionId, each, on.get(each.written))),
        };
    }

    /** What the frames of a batch say of the subscriptions; no key when they say nothing. */
    statesOf(
        connectionId: string,
        records: readonly ActivityRecord[],
    ): { subscriptions?: WsSubscriptionState[] } {
        const lines = this.lines.get(connectionId);
        const subscriptions = records.flatMap((record) => {
            const said = saidOf(record);

            if (said === undefined) {
                return [];
            }

            return linesOf(lines, said.filter).map((destination) => ({ destination, ...said }));
        });

        return subscriptions.length === 0 ? {} : { subscriptions };
    }

    clear(): void {
        this.lines.clear();
    }

    private settled(
        connectionId: string,
        { destination, written }: SocketSubscription,
        read: Line | undefined,
    ): boolean {
        const lines = this.lines.get(connectionId);

        if (read === undefined || lines?.get(written) !== read) {
            return false;
        }

        lines.set(written, { ...read, filter: destination });

        return true;
    }

    private wanted(connectionId: string, filter: string): boolean {
        const lines = [...(this.lines.get(connectionId)?.values() ?? [])];

        return lines.some((line) => line.on && line.filter === filter);
    }
}
