import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport, ResourceUri } from '@mandor/schema';
import { IconButton } from '@mandor/ui';
import { useStore } from 'zustand';

import { connectionsStore } from '../../../features/connections/connections-store.js';
import { keyedSubscriptions } from '../../../features/connections/lib/subscription-lines.js';
import { LiveSubscription } from './LiveSubscription.js';

type LiveSubscriptionsProps = {
    /** The connection whose subscriptions stand here; none for a timeline that belongs to none. */
    connectionId: string | undefined;
    resource: ResourceUri;
};

/** The transports whose connections subscribe to addresses of their own choosing. */
const SUBSCRIBES: Readonly<Record<ConnectionTransport, boolean>> = {
    graphql: false,
    grpc: false,
    mqtt: true,
    socketio: false,
    sse: false,
    stomp: true,
    websocket: false,
};

/**
 * What a broker connection is subscribed to, in a line over its timeline: each filter with what
 * the broker made of it, its switch, and the way to one more. Pressing a filter holds the
 * timeline to what came in through it.
 */
export function LiveSubscriptions({ connectionId, resource }: LiveSubscriptionsProps) {
    const messages = useMessages('connections');
    const connection = useStore(connectionsStore, (state) =>
        state.connections.find(({ id }) => id === connectionId),
    );

    if (connection === undefined || !SUBSCRIBES[connection.transport]) {
        return null;
    }

    const subscriptions = connection.subscriptions ?? [];

    return (
        <div
            className="flex h-section shrink-0 items-center gap-gap-control border-b border-border-subtle px-pad-panel text-xs text-text-secondary"
            data-part="live-subscriptions"
        >
            <NoSubscriptions count={subscriptions.length} />
            <ul
                aria-label={messages('sectionSubscriptions')}
                className="flex min-w-0 items-center gap-gap-control overflow-x-auto"
                data-part="live-subscription-list"
            >
                {keyedSubscriptions(subscriptions).map(({ entry, key }) => (
                    <LiveSubscription
                        connection={connection}
                        entry={entry}
                        key={key}
                        resource={resource}
                    />
                ))}
            </ul>
            <IconButton
                icon="add"
                label={messages('addSubscription')}
                onClick={() => {
                    const { askSettings, homes } = connectionsStore.getState();
                    const workspaceId = homes[connection.id];

                    if (workspaceId !== undefined) {
                        askSettings({
                            connectionId: connection.id,
                            section: 'subscriptions',
                            workspaceId,
                        });
                    }
                }}
                size="xs"
            />
        </div>
    );
}

function NoSubscriptions({ count }: { count: number }) {
    const messages = useMessages('connections');

    if (count > 0) {
        return null;
    }

    return <span>{messages('noSubscriptions')}</span>;
}
