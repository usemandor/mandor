import { useMessages } from '@mandor/i18n';
import type { GrpcDefinitionEntry } from '@mandor/schema';
import { useFailureToast } from '@mandor/shell';
import { InlineNameInput } from '@mandor/ui';

import { syncBridge } from '../../../../app/sync-bridge.js';
import { changeGrpcDefinitions } from '../../lib/change-grpc-definitions.js';

type GrpcDefinitionNameProps = {
    /** The definition being renamed; with none, there is no field. */
    chosen: GrpcDefinitionEntry | undefined;
    workspaceId: string;
    onDone: () => void;
};

/** The field a definition is renamed in, beside the method of the request that reads it. */
export function GrpcDefinitionName({ chosen, onDone, workspaceId }: GrpcDefinitionNameProps) {
    const labels = useMessages('grpc');
    const fail = useFailureToast();

    if (chosen === undefined) {
        return null;
    }

    return (
        <span
            className="flex w-40 min-w-0 items-center px-pad-control text-sm"
            data-part="grpc-definition-name"
        >
            <InlineNameInput
                label={labels('renameField')}
                onCancel={onDone}
                onCommit={(name) => {
                    const wanted = name.trim();

                    if (wanted === '') {
                        return false;
                    }

                    onDone();
                    changeGrpcDefinitions(
                        syncBridge.grpc.renameDefinition({
                            id: chosen.id,
                            name: wanted,
                            workspaceId,
                        }),
                        fail,
                    );

                    return true;
                }}
                value={chosen.name}
            />
        </span>
    );
}
