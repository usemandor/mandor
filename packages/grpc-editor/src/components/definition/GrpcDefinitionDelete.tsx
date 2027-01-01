import { useMessages } from '@mandor/i18n';
import type { GrpcDefinitionEntry } from '@mandor/schema';
import { bridge, useFailureToast } from '@mandor/shell';
import { ConfirmDialog } from '@mandor/ui';

import { changeGrpcDefinitions } from '../../lib/change-grpc-definitions.js';

type GrpcDefinitionDeleteProps = {
    /** The definition asked to be deleted; with none, the dialog is closed. */
    chosen: GrpcDefinitionEntry | undefined;
    workspaceId: string;
    onDeleted: () => void;
    onDone: () => void;
};

/** Deleting a definition asks first: everything that reads it is left without one. */
export function GrpcDefinitionDelete({
    chosen,
    onDeleted,
    onDone,
    workspaceId,
}: GrpcDefinitionDeleteProps) {
    const labels = useMessages('grpc');
    const fail = useFailureToast();

    if (chosen === undefined) {
        return null;
    }

    return (
        // modal-policy: irreversible-confirmation
        <ConfirmDialog
            cancelLabel={labels('cancel')}
            confirmLabel={labels('deleteConfirm')}
            description={labels('deleteDescription')}
            onCancel={onDone}
            onConfirm={() => {
                onDone();
                // Whoever deleted it goes back to its server; the others say it is gone.
                changeGrpcDefinitions(
                    bridge.grpc.deleteDefinition({ id: chosen.id, workspaceId }),
                    fail,
                    onDeleted,
                );
            }}
            onOpenChange={onDone}
            open
            title={labels('deleteTitle', { name: chosen.name })}
        />
    );
}
