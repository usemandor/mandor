import { useMessages } from '@mandor/i18n';
import { fireAndForget, isApplePlatform, shortcutLabel } from '@mandor/shell';
import { EditorRailButton, EditorRailRule, EditorRailSend } from '@mandor/ui';
import { useStore } from 'zustand';

import { grpcComposerStore } from '../../../../events/composer-events-store.js';
import { endSending } from '../../../../grpc-call/end-sending.js';
import { liveCallOf, sendableCallOf } from '../../../../grpc-call/live-call-of.js';
import { startAnotherCall } from '../../../../grpc-call/submit-call.js';
import { liveOperationsStore } from '../../../../operation-composer/live-operations-store.js';
import { stopOperation } from '../../../../operation-composer/stop-operation.js';
import { useWorkspaceScope } from '../../hooks/useWorkspaceScope.js';

type GrpcRailLeadProps = {
    connectionId: string;
    onSend: () => void;
};

/**
 * What leads the rail on a gRPC connection. The accent button starts a call of the method, or
 * sends one more message on the one that takes them; ending the sending and cancelling are apart,
 * and drawn only while there is a call to do it to.
 */
export function GrpcRailLead({ connectionId, onSend }: GrpcRailLeadProps) {
    const messages = useMessages('connections');
    const method = useStore(
        grpcComposerStore,
        (state) => state.byConnection[connectionId]?.event ?? '',
    );
    const sendable = useStore(liveOperationsStore, (state) =>
        sendableCallOf(state.byConnection[connectionId], method),
    );

    return (
        <>
            <EditorRailSend
                label={messages(sendable === undefined ? 'startCall' : 'send')}
                onClick={onSend}
                shortcut={shortcutLabel('$mod+Enter', isApplePlatform())}
            />
            <SendingActions callId={sendable?.operationId} connectionId={connectionId} />
            <CancelCall connectionId={connectionId} method={method} />
            <EditorRailRule />
        </>
    );
}

type SendingActionsProps = { callId: string | undefined; connectionId: string };

/** What a call that still takes messages offers beside the send. */
function SendingActions({ callId, connectionId }: SendingActionsProps) {
    const messages = useMessages('connections');
    const scope = useWorkspaceScope();

    if (callId === undefined) {
        return null;
    }

    return (
        <>
            <EditorRailButton
                icon="check-all"
                label={messages('endSending')}
                onClick={() => {
                    endSending(connectionId, callId);
                }}
            />
            <EditorRailButton
                icon="add"
                label={messages('startAnotherCall')}
                onClick={() => {
                    if (scope !== null) {
                        startAnotherCall(connectionId, scope.workspaceId);
                    }
                }}
            />
        </>
    );
}

/** The cancel of the call the send goes to, or of the newest one of the method. */
function CancelCall({ connectionId, method }: { connectionId: string; method: string }) {
    const messages = useMessages('connections');
    const callId = useStore(liveOperationsStore, (state) => {
        const alive = state.byConnection[connectionId];
        const call = sendableCallOf(alive, method) ?? liveCallOf(alive, method);

        return call?.operationId;
    });

    if (callId === undefined) {
        return null;
    }

    return (
        <EditorRailButton
            icon="circle-slash"
            label={messages('cancelCall')}
            onClick={() => {
                fireAndForget(stopOperation(connectionId, callId));
            }}
        />
    );
}
