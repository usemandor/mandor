import { useMessages } from '@mandor/i18n';
import { CheckAllIcon } from '@mandor/icons';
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
 * script, and its tooltip says how far it reaches before it is pressed. In a narrow band its word
 * gives way to a glyph, so what the band warns of is still read.
 */
export function TrustWorkspaceButton({ workspaceId, onTrusted }: TrustWorkspaceButtonProps) {
    const labels = useMessages('collections');
    const notifyFailure = useFailureToast();

    return (
        <Tooltip content={labels('scriptTrustHelp')}>
            <Button
                className="@max-xl:w-control-sm @max-xl:px-0"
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
                <CheckAllIcon className="hidden @max-xl:block" />
                <span className="@max-xl:sr-only">{labels('scriptTrust')}</span>
            </Button>
        </Tooltip>
    );
}
