import { useMessages } from '@mandor/i18n';
import { fireAndForget, trustWorkspace, useFailureToast } from '@mandor/shell';
import { Button, Tooltip } from '@mandor/ui';

type TrustWorkspaceButtonProps = {
    workspaceId: string;
    /** Main wrote it: from here every script of the workspace runs. */
    onTrusted?: (() => void) | undefined;
};

/**
 * The way out of approving hundreds of scripts one by one: the person trusts the workspace, and
 * every script it has or receives runs on this machine. It stands beside the approval of one
 * script, and its tooltip says how far it reaches before it is pressed.
 */
export function TrustWorkspaceButton({ workspaceId, onTrusted }: TrustWorkspaceButtonProps) {
    const labels = useMessages('collections');
    const notifyFailure = useFailureToast();

    return (
        <Tooltip content={labels('scriptTrustHelp')}>
            <Button
                data-part="script-trust"
                onClick={() => {
                    fireAndForget(
                        trustWorkspace({ trusted: true, workspaceId }).then((result) => {
                            if (result.ok) {
                                onTrusted?.();

                                return;
                            }

                            notifyFailure(result.error.code);
                        }),
                    );
                }}
                size="sm"
                variant="secondary"
            >
                {labels('scriptTrust')}
            </Button>
        </Tooltip>
    );
}
