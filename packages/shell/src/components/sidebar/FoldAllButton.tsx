import { IconButton } from '@mandor/ui';

import { useShellStore } from '../../hooks/useShellStore.js';

type FoldAllButtonProps = {
    label: string;
    onFold: () => void;
};

/**
 * Closes every folder of the tree of a section at once, from its header. It stands there with
 * nothing to close too, and waits only for a workspace.
 */
export function FoldAllButton({ label, onFold }: FoldAllButtonProps) {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);

    return (
        <IconButton
            disabled={workspaceId === null}
            disabledReason={label}
            icon="collapse-all"
            label={label}
            onClick={onFold}
        />
    );
}
