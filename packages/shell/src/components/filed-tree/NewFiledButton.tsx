import type { IconName } from '@mandor/icons';
import { IconButton } from '@mandor/ui';

import { useShellStore } from '../../hooks/useShellStore.js';
import { useUnfoldSection } from '../../hooks/useUnfoldSection.js';

type NewFiledButtonProps = {
    icon: IconName;
    label: string;
    onMake: (workspaceId: string) => void;
};

/**
 * Makes one thing of a tree from the header of its section, which is there whether or not the tree
 * holds anything. A folded section opens first, so the row being named is there to see.
 */
export function NewFiledButton({ icon, label, onMake }: NewFiledButtonProps) {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const unfold = useUnfoldSection();

    return (
        <span data-part="new-filed-button">
            <IconButton
                disabled={workspaceId === null}
                disabledReason={label}
                icon={icon}
                label={label}
                onClick={() => {
                    if (workspaceId === null) {
                        return;
                    }

                    unfold();
                    onMake(workspaceId);
                }}
                size="sm"
            />
        </span>
    );
}
