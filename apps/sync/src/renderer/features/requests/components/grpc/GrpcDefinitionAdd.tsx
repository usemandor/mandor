import { useMessages } from '@mandor/i18n';
import { useFailureToast } from '@mandor/shell';
import { MenuItem } from '@mandor/ui';

import { syncBridge } from '../../../../app/sync-bridge.js';
import { changeGrpcDefinitions } from '../../lib/change-grpc-definitions.js';

type GrpcDefinitionAddProps = {
    workspaceId: string;
    onAdded: (id: string) => void;
};

const SOURCES = [
    { from: 'files', word: 'addFiles' },
    { from: 'folder', word: 'addFolder' },
] as const;

/** Makes a definition of .proto files, or of a folder of them, and reads it at once. */
export function GrpcDefinitionAdd({ onAdded, workspaceId }: GrpcDefinitionAddProps) {
    const labels = useMessages('grpc');
    const fail = useFailureToast();

    return (
        <>
            {SOURCES.map(({ from, word }) => (
                <MenuItem
                    key={from}
                    onSelect={() => {
                        changeGrpcDefinitions(
                            syncBridge.grpc.addDefinition({ from, workspaceId }),
                            fail,
                            (entry) => {
                                if (entry !== null) {
                                    onAdded(entry.id);
                                }
                            },
                        );
                    }}
                >
                    {labels(word)}
                </MenuItem>
            ))}
        </>
    );
}
