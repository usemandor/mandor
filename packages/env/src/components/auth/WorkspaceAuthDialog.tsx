import { useMessages } from '@mandor/i18n';
import type { ErrorCode } from '@mandor/ipc';
import type { ApiKeyPlacement, ConcreteAuth } from '@mandor/schema';
import { useFailureToast, useShellStore } from '@mandor/shell';
import { Dialog, DialogBody } from '@mandor/ui';
import { useStore } from 'zustand';
import { useEffect, useState, type ReactNode } from 'react';

import { envStore } from '../../env-store.js';
import { useEnvironments } from '../../hooks/useEnvironments.js';
import { useWorkspaceAuth } from '../../hooks/useWorkspaceAuth.js';
import { rulingEnvironmentId } from '../../lib/ruling-environment.js';
import { onWorkspaceAuthRequested } from '../../lib/workspace-auth-request.js';
import { AuthEditor } from './AuthEditor.js';

type WorkspaceAuthDialogProps = {
    /** Where an API key may go in this app. The app that mounts the dialog decides. */
    placements: readonly ApiKeyPlacement[];
    /** The schemes this app applies; every one when it names none. */
    schemes?: readonly ConcreteAuth['type'][] | undefined;
};

/**
 * The auth everything below the open workspace inherits, on top of the window once its line
 * rings. Both apps mount it, each with the placements and schemes it applies.
 */
export function WorkspaceAuthDialog({ placements, schemes }: WorkspaceAuthDialogProps): ReactNode {
    const [open, setOpen] = useState(false);

    useEffect(
        () =>
            onWorkspaceAuthRequested(() => {
                setOpen(true);
            }),
        [],
    );

    if (!open) {
        return null;
    }

    return (
        <OpenAuthDialog
            onClose={() => {
                setOpen(false);
            }}
            placements={placements}
            schemes={schemes}
        />
    );
}

type OpenAuthDialogProps = WorkspaceAuthDialogProps & { onClose: () => void };

/** Reads the auth only while it is on screen. */
function OpenAuthDialog({ onClose, placements, schemes }: OpenAuthDialogProps) {
    const messages = useMessages('auth');
    const notifyFailure = useFailureToast();
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const environments = useEnvironments();
    const rulingId = useStore(envStore, (state) =>
        workspaceId === null ? null : rulingEnvironmentId(state, workspaceId, undefined),
    );
    const environment = environments.find((entry) => entry.id === rulingId);
    const { auth, setAuth } = useWorkspaceAuth(workspaceId);

    const fail = (code: ErrorCode): void => {
        notifyFailure(code);
    };

    // The fields of the auth suggest variables of the active environment; they declare nothing
    // from here: the variables are edited where the environments are.
    const variablesChanged = (): void => undefined;

    return (
        // modal-policy: short-config-form
        <Dialog
            closeLabel={messages('close')}
            onOpenChange={(next) => {
                if (!next) {
                    onClose();
                }
            }}
            open
            title={messages('title')}
        >
            <DialogBody>
                <AuthEditor
                    environment={environment}
                    environmentId={rulingId}
                    inheritable={false}
                    level={workspaceId ?? ''}
                    onChange={(next) => {
                        setAuth(next ?? null, fail);
                    }}
                    onVariablesChange={variablesChanged}
                    parentPath={null}
                    placements={placements}
                    schemes={schemes}
                    value={auth ?? undefined}
                />
            </DialogBody>
        </Dialog>
    );
}
