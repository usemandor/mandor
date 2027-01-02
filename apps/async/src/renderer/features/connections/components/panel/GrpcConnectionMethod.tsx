import { GrpcMethodPicker, useGrpcContract, type GrpcPick } from '@mandor/grpc-editor';
import { useStore } from 'zustand';

import { asyncBridge } from '../../../../app/async-bridge.js';
import { grpcComposerStore } from '../../../../events/composer-events-store.js';
import { useConnectionGrpcPlace } from '../../hooks/useConnectionGrpcPlace.js';
import { scheduleConnectionWrite } from '../../lib/pending-connection-write.js';

type GrpcConnectionMethodProps = {
    connectionId: string;
};

/**
 * The method the composer of a gRPC connection calls, in the band that names its message. The
 * definition it is picked from belongs to the connection; the method and the message, to what is
 * composed.
 */
export function GrpcConnectionMethod({ connectionId }: GrpcConnectionMethodProps) {
    const { connection, place, workspaceId } = useConnectionGrpcPlace(connectionId);
    const composed = useStore(grpcComposerStore, (state) => state.byConnection[connectionId]);
    const definition = connection?.grpc?.definition;
    const contract = useGrpcContract({
        fromDefinition: definition !== undefined,
        holder: connectionId,
        place,
        reader: () => () =>
            asyncBridge.ws.grpcContract({
                connectionId,
                workspaceId,
                ...(definition === undefined ? {} : { definition }),
            }),
        workspaceId,
    });

    function change(changes: Partial<GrpcPick>): void {
        const { method, message } = changes;

        if ('definition' in changes && connection !== undefined) {
            const grpc = { ...connection.grpc, definition: changes.definition };

            scheduleConnectionWrite({ workspaceId }, connection, { grpc });
        }

        if (method !== undefined) {
            grpcComposerStore.getState().setEvent(connectionId, method);
        }

        if (message !== undefined) {
            grpcComposerStore.getState().setPayload(connectionId, message);
        }
    }

    return (
        <GrpcMethodPicker
            block={{
                definition,
                message: composed?.payload ?? '',
                method: composed?.event ?? '',
            }}
            contract={contract}
            onChange={change}
            room="shared"
            workspaceId={workspaceId}
        />
    );
}
