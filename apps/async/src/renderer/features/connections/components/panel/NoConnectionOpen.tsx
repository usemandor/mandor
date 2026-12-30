import { useMessages } from '@mandor/i18n';
import { CONNECTION_TRANSPORTS } from '@mandor/schema';
import { CommandAction, StartPage } from '@mandor/shell';
import { EmptyAction, EmptyActions } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { useStartConnection } from '../../hooks/useStartConnection.js';
import { TRANSPORT_ICONS } from '../../lib/transport-icons.js';
import { TRANSPORT_LABELS } from '../../lib/transport-labels.js';

/**
 * What a group of the window shows while it holds no connection: first a new one of each
 * transport, with whatever else the app brings in written inside, then what finds one that is
 * already here.
 */
export function NoConnectionOpen({ children }: PropsWithChildren) {
    const commands = useMessages('commands');
    const messages = useMessages('connections');
    const shell = useMessages('shell');
    const start = useStartConnection();

    return (
        <StartPage label={messages('noConnectionOpen')}>
            <EmptyActions>
                {CONNECTION_TRANSPORTS.map((transport) => (
                    <EmptyAction
                        icon={TRANSPORT_ICONS[transport]}
                        key={transport}
                        onClick={() => {
                            start?.(transport);
                        }}
                    >
                        {messages(TRANSPORT_LABELS[transport])}
                    </EmptyAction>
                ))}
                {children}
            </EmptyActions>
            <EmptyActions>
                <CommandAction command="workspace.search" icon="search">
                    {commands('searchWorkspace')}
                </CommandAction>
                <CommandAction command="shell.commandPalette" icon="console">
                    {shell('searchCommands')}
                </CommandAction>
            </EmptyActions>
        </StartPage>
    );
}
