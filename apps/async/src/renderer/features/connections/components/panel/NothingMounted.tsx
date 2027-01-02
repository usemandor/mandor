import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { EmptyState } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { TRANSPORT_ICONS } from '../../lib/transport-icons.js';

/** What is missing, said in the words of what each transport sends. */
type Words = {
    body: 'noMessageOpenBody' | 'noOperationOpenBody';
    title: 'noMessageOpen' | 'noOperationOpen';
};

const MESSAGE = { body: 'noMessageOpenBody', title: 'noMessageOpen' } as const;

/** A transport that only listens misses nothing: it has no words, and no half. */
const WORDS: Readonly<Record<ConnectionTransport, Words | undefined>> = {
    graphql: { body: 'noOperationOpenBody', title: 'noOperationOpen' },
    grpc: MESSAGE,
    mqtt: MESSAGE,
    socketio: MESSAGE,
    sse: undefined,
    stomp: MESSAGE,
    websocket: MESSAGE,
};

type NothingMountedProps = PropsWithChildren<{ transport: ConnectionTransport }>;

/**
 * What the half of a connection shows while nothing is mounted on it.
 *
 * A composer with nothing to compose reads as a failure; a line saying what is missing reads as
 * what it is, and the collection on the lateral is already the way out of it. A connection that
 * has another way out writes it inside. The activity beside it stays: it belongs to the
 * connection, not to what is mounted.
 */
export function NothingMounted({ children, transport }: NothingMountedProps) {
    const messages = useMessages('connections');
    const words = WORDS[transport];

    if (words === undefined) {
        return null;
    }

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="nothing-mounted">
            <EmptyState
                description={messages(words.body)}
                icon={TRANSPORT_ICONS[transport]}
                title={messages(words.title)}
            >
                {children}
            </EmptyState>
        </div>
    );
}
