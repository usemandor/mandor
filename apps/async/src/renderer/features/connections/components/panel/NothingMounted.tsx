import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { EmptyState, type IconName } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

/** What is missing, said in the words of what each transport sends. */
type Words = {
    body: 'noMessageOpenBody' | 'noOperationOpenBody';
    icon: IconName;
    title: 'noMessageOpen' | 'noOperationOpen';
};

const MESSAGE = { body: 'noMessageOpenBody', title: 'noMessageOpen' } as const;

const WORDS: Readonly<Record<ConnectionTransport, Words>> = {
    graphql: { body: 'noOperationOpenBody', icon: 'graphql', title: 'noOperationOpen' },
    socketio: { ...MESSAGE, icon: 'transport-socketio' },
    websocket: { ...MESSAGE, icon: 'transport-websocket' },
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
    const { body, icon, title } = WORDS[transport];

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="nothing-mounted">
            <EmptyState description={messages(body)} icon={icon} title={messages(title)}>
                {children}
            </EmptyState>
        </div>
    );
}
