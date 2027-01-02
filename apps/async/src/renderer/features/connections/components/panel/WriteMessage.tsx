import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { EmptyAction, EmptyActions } from '@mandor/ui';

import {
    grpcComposerStore,
    mqttComposerStore,
    stompComposerStore,
} from '../../../../events/composer-events-store.js';

/** A message written in the connection: free text, with no file and no address behind it yet. */
const BLANK = {
    event: '',
    eventName: '',
    eventResource: '',
    payload: '',
    payloadType: 'json',
    schema: '',
} as const;

/**
 * Where a message written by hand is held, for the transports that offer it: a call picks its
 * method in it, and a broker is often tried with one publish to an address.
 */
const WRITTEN_IN: Partial<Record<ConnectionTransport, typeof grpcComposerStore>> = {
    grpc: grpcComposerStore,
    mqtt: mqttComposerStore,
    stomp: stompComposerStore,
};

type WriteMessageProps = {
    connectionId: string;
    transport: ConnectionTransport;
};

/** The way to write a message by hand; none for a transport that only takes them from the side. */
export function WriteMessage({ connectionId, transport }: WriteMessageProps) {
    const messages = useMessages('connections');
    const store = WRITTEN_IN[transport];

    if (store === undefined) {
        return null;
    }

    return (
        <EmptyActions>
            <EmptyAction
                icon="edit"
                onClick={() => {
                    store.getState().select(connectionId, BLANK);
                }}
            >
                {messages('writeMessage')}
            </EmptyAction>
        </EmptyActions>
    );
}
