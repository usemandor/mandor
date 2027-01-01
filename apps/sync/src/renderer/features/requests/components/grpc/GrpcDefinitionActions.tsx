import { useMessages } from '@mandor/i18n';
import type { GrpcDefinitionEntry } from '@mandor/schema';
import { useFailureToast } from '@mandor/shell';
import { MenuItem } from '@mandor/ui';

import { syncBridge } from '../../../../app/sync-bridge.js';
import { changeGrpcDefinitions } from '../../lib/change-grpc-definitions.js';

type GrpcDefinitionActionsProps = {
    /** The definition of the workspace the request reads, when it is still there. */
    chosen: GrpcDefinitionEntry | undefined;
    /** Whether the request asks its server instead. */
    server: boolean;
    workspaceId: string;
    onAsk: (asked: 'delete' | 'rename') => void;
    onAskServer: () => void;
};

const REPLACEMENTS = [
    { from: 'files', word: 'replaceFiles' },
    { from: 'folder', word: 'replaceFolder' },
] as const;

/** What can be done with the source in force: ask the server again, or change the definition. */
export function GrpcDefinitionActions({
    chosen,
    onAsk,
    onAskServer,
    server,
    workspaceId,
}: GrpcDefinitionActionsProps) {
    const labels = useMessages('grpc');
    const fail = useFailureToast();

    if (server) {
        return <MenuItem onSelect={onAskServer}>{labels('askServer')}</MenuItem>;
    }

    if (chosen === undefined) {
        return null;
    }

    return (
        <>
            {REPLACEMENTS.map(({ from, word }) => (
                <MenuItem
                    key={from}
                    onSelect={() => {
                        changeGrpcDefinitions(
                            syncBridge.grpc.addDefinition({
                                from,
                                replaceId: chosen.id,
                                workspaceId,
                            }),
                            fail,
                        );
                    }}
                >
                    {labels(word)}
                </MenuItem>
            ))}
            <MenuItem
                onSelect={() => {
                    onAsk('rename');
                }}
            >
                {labels('rename')}
            </MenuItem>
            <MenuItem
                onSelect={() => {
                    onAsk('delete');
                }}
            >
                {labels('delete')}
            </MenuItem>
        </>
    );
}
