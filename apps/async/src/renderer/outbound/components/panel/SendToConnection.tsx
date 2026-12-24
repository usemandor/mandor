import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { Button } from '@mandor/ui';

import type { ComposedKind } from '../../../composer/composed-kind.js';
import { useSendChoices } from '../../hooks/useSendChoices.js';
import type { OutboundTarget } from '../../outbound-port.js';
import { targetsFor } from '../../targets-for.js';
import { SendTargetButton } from './SendTargetButton.js';
import { SendTargetPopover } from './SendTargetPopover.js';

/** What the list says with no connection that can send it, and the ways to make one. */
const WAYS = {
    message: {
        none: 'sendNoSocket',
        fresh: [
            { label: 'newWebSocketConnection', transport: 'websocket' },
            { label: 'newSocketioConnection', transport: 'socketio' },
        ],
    },
    operation: {
        none: 'sendNoGraphql',
        fresh: [{ label: 'newGraphqlConnection', transport: 'graphql' }],
    },
} as const satisfies Record<ComposedKind, unknown>;

type SendToConnectionProps = {
    kind: ComposedKind;
    onNewConnection: (transport: ConnectionTransport) => void;
    onSend: (target: OutboundTarget) => void;
};

/**
 * Where an item of the collection goes from its own tab. One connection that can send it and is up
 * is not a choice and takes it without asking; any other case is, and the list always ends in the
 * ways to make one, so the button is never a dead end. A connection that is shut is on the list
 * too: it is opened and the item leaves once it has answered.
 */
export function SendToConnection({ kind, onNewConnection, onSend }: SendToConnectionProps) {
    const messages = useMessages('messages');
    const { choices, close, onOpenChange, pick } = useSendChoices({
        onSend,
        targets: () => targetsFor(kind),
    });

    return (
        <SendTargetPopover choices={choices} onOpenChange={onOpenChange}>
            <NoConnection choices={choices} kind={kind} />
            {(choices ?? []).map((each) => (
                <SendTargetButton key={each.id} onPick={pick} target={each} />
            ))}
            <div
                className="mt-1 flex flex-col border-t border-border-subtle pt-1"
                data-part="send-new"
            >
                {WAYS[kind].fresh.map(({ label, transport }) => (
                    <Button
                        className="justify-start"
                        key={transport}
                        onClick={() => {
                            close();
                            onNewConnection(transport);
                        }}
                        size="sm"
                        variant="ghost"
                    >
                        {messages(label)}
                    </Button>
                ))}
            </div>
        </SendTargetPopover>
    );
}

type NoConnectionProps = {
    choices: OutboundTarget[] | null;
    kind: ComposedKind;
};

function NoConnection({ choices, kind }: NoConnectionProps) {
    const messages = useMessages('messages');

    if (choices?.length !== 0) {
        return null;
    }

    return <p className="px-2 py-1 text-sm text-text-secondary">{messages(WAYS[kind].none)}</p>;
}
