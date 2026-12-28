import { useMessages } from '@mandor/i18n';
import { CONNECTION_TRANSPORTS, type ConnectionTransport } from '@mandor/schema';
import { fireAndForget, useFailureToast, useUnfoldSection } from '@mandor/shell';
import { IconButton, Menu, MenuContent, MenuItem, MenuTrigger } from '@mandor/ui';

import { useWorkspaceScope } from '../../hooks/useWorkspaceScope.js';
import { startConnection } from '../../lib/start-connection.js';
import { TRANSPORT_LABELS } from '../../lib/transport-labels.js';
import { TransportLogo } from '../transport/TransportLogo.js';

/**
 * Starts one connection from the header of the section, where it is there whether or not the
 * workspace holds any: the one place a connection is made. The list asks which transport it
 * speaks — WebSocket, Socket.IO or GraphQL — and the connection opens in the group the window
 * has in front, its row left naming it. A folded section opens first, so the row being named is
 * there to see.
 */
export function NewConnectionEntry() {
    const messages = useMessages('connections');
    const notifyFailure = useFailureToast();
    const scope = useWorkspaceScope();
    const unfold = useUnfoldSection();

    function start(transport: ConnectionTransport): void {
        unfold();
        fireAndForget(
            startConnection({
                name: messages('newConnection'),
                notify: notifyFailure,
                scope,
                transport,
            }),
        );
    }

    return (
        <Menu>
            <MenuTrigger>
                <IconButton
                    disabled={scope === null}
                    disabledReason={messages('newConnection')}
                    icon="add"
                    label={messages('newConnection')}
                    size="sm"
                />
            </MenuTrigger>
            <MenuContent>
                {CONNECTION_TRANSPORTS.map((transport) => (
                    <MenuItem
                        key={transport}
                        onSelect={() => {
                            start(transport);
                        }}
                    >
                        <TransportLogo transport={transport} />
                        {messages(TRANSPORT_LABELS[transport])}
                    </MenuItem>
                ))}
            </MenuContent>
        </Menu>
    );
}
