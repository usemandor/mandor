import { useMessages } from '@mandor/i18n';
import type { Connection, ResourceUri, SubscriptionEntry } from '@mandor/schema';
import { Button, Switch } from '@mandor/ui';
import { useStore } from 'zustand';

import { SubscriptionSwatch } from '../../../features/connections/components/dialog/SubscriptionSwatch.js';
import { connectionsStore } from '../../../features/connections/connections-store.js';
import { liveBrokerStore } from '../../../features/connections/live-broker-store.js';
import { selectConnectionStateFor } from '../../../features/connections/selectors.js';
import { switchSubscription } from '../../../features/connections/lib/switch-subscription.js';
import { activityStore } from '../../activity-store.js';
import { COMPARED_WHOLE } from '../../lib/address-covers.js';
import { useActivityStore } from '../../hooks/useActivityStore.js';
import { selectNarrowingFor } from '../../select-narrowing-for.js';
import { subscriptionStateWords } from '../../lib/subscription-state-words.js';

type LiveSubscriptionProps = {
    connection: Connection;
    entry: SubscriptionEntry;
    resource: ResourceUri;
};

/** One filter of the line: its color, its name, what it stands at and its switch. */
export function LiveSubscription({ connection, entry, resource }: LiveSubscriptionProps) {
    const messages = useMessages('connections');
    const narrowing = useActivityStore(selectNarrowingFor(resource));
    const socket = useStore(connectionsStore, selectConnectionStateFor(connection.id));
    const state = useStore(
        liveBrokerStore,
        (kept) => kept.byConnection[connection.id]?.subscriptions[entry.destination],
    );
    const resolved = useStore(
        liveBrokerStore,
        (kept) => kept.byConnection[connection.id]?.filters?.[entry.destination],
    );
    const filter = resolved ?? entry.destination;
    const held = narrowing.topicFilter === filter;
    const { transport } = connection;
    const words = subscriptionStateWords({ entry, socket, state, transport }, messages);

    return (
        <li className="flex shrink-0 items-center gap-gap-tight" data-part="live-subscription">
            <SubscriptionSwatch color={entry.color} />
            <Button
                aria-pressed={held}
                className={held ? 'max-w-45 bg-surface-selected text-xs' : 'max-w-45 text-xs'}
                onClick={() => {
                    activityStore.getState().setNarrowing(resource, {
                        ...narrowing,
                        topicFilter: held ? undefined : filter,
                        topicWhole: COMPARED_WHOLE[transport],
                    });
                }}
                size="sm"
                variant="ghost"
            >
                <span className="min-w-0 truncate">{entry.destination}</span>
            </Button>
            <span className="shrink-0">{words}</span>
            <Switch
                checked={entry.enabled}
                label={messages('subscriptionSwitch', { filter: entry.destination })}
                onCheckedChange={(enabled) => {
                    switchSubscription(connection, entry, enabled);
                }}
            />
        </li>
    );
}
