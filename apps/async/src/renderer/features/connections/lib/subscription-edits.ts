import type { Connection, SubscriptionEntry } from '@mandor/schema';

/** What an edit of a connection asks of its open socket. */
export type SubscriptionEdits = { asked: SubscriptionEntry[]; dropped: string[] };

/** What the broker is asked for: the switched-on ones, by filter and how they are delivered. */
function askedOf(connection: Connection): Map<string, SubscriptionEntry> {
    const enabled = (connection.subscriptions ?? []).filter((each) => each.enabled);

    return new Map(enabled.map((each) => [each.destination, each]));
}

/** What changed in what is asked for; a color is nothing the broker knows. */
export function subscriptionEditsOf(before: Connection, after: Connection): SubscriptionEdits {
    const held = askedOf(before);
    const wanted = askedOf(after);
    const asked = [...wanted.values()].filter((each) => {
        const was = held.get(each.destination);

        return was === undefined || JSON.stringify(was.mqtt) !== JSON.stringify(each.mqtt);
    });

    return { asked, dropped: [...held.keys()].filter((destination) => !wanted.has(destination)) };
}
