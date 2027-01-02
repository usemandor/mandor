import { useMessages } from '@mandor/i18n';
import { CommandAction, StartPage } from '@mandor/shell';
import { EmptyActions } from '@mandor/ui';

import { SyncImportAction } from './SyncImportAction.js';

/**
 * What a group of the Sync window shows while it holds no tab: first what brings a request in,
 * then what finds one that is already here.
 */
export function NoTabOpen() {
    const commands = useMessages('commands');
    const messages = useMessages('sync');
    const requests = useMessages('requests');
    const shell = useMessages('shell');

    return (
        <StartPage label={messages('noTabOpen')}>
            <EmptyActions>
                <CommandAction command="request.new" icon="http">
                    {requests('httpRequest')}
                </CommandAction>
                <CommandAction command="request.newGraphql" icon="graphql">
                    {requests('graphqlRequest')}
                </CommandAction>
                <CommandAction command="request.newGrpc" icon="transport-grpc">
                    {requests('grpcRequest')}
                </CommandAction>
                <SyncImportAction place="empty" />
            </EmptyActions>
            <EmptyActions>
                <CommandAction command="workspace.search" icon="search">
                    {commands('searchWorkspace')}
                </CommandAction>
                <CommandAction command="shell.commandPalette" icon="console">
                    {shell('searchCommands')}
                </CommandAction>
                <CommandAction command="history.open" icon="history">
                    {commands('openHistory')}
                </CommandAction>
            </EmptyActions>
        </StartPage>
    );
}
