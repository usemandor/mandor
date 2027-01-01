import { useMessages } from '@mandor/i18n';
import { EmptyAction, EmptyActions } from '@mandor/ui';

import { grpcComposerStore } from '../../../../events/composer-events-store.js';

/** A message written in the connection: free text, with no file and no method behind it yet. */
const BLANK = {
    event: '',
    eventName: '',
    eventResource: '',
    payload: '',
    payloadType: 'json',
    schema: '',
} as const;

type WriteCallMessageProps = {
    connectionId: string;
};

/** The way to write the message of a call by hand, which is where its method is picked. */
export function WriteCallMessage({ connectionId }: WriteCallMessageProps) {
    const messages = useMessages('connections');

    return (
        <EmptyActions>
            <EmptyAction
                icon="edit"
                onClick={() => {
                    grpcComposerStore.getState().select(connectionId, BLANK);
                }}
            >
                {messages('writeMessage')}
            </EmptyAction>
        </EmptyActions>
    );
}
