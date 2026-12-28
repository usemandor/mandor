import { useMessages } from '@mandor/i18n';
import { fireAndForget, useShellStore, useUnfoldSection } from '@mandor/shell';
import { IconButton } from '@mandor/ui';

import { createDocFolder } from '../../lib/create-doc-folder.js';

/**
 * Makes a folder of docs at the top, from the header of the section, which is there whether or
 * not the workspace holds anything. A folded section opens first, so the row is there to see.
 */
export function NewDocFolder() {
    const messages = useMessages('docs');
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const unfold = useUnfoldSection();

    return (
        <span data-part="new-doc-folder">
            <IconButton
                disabled={workspaceId === null}
                disabledReason={messages('newFolder')}
                icon="add-folder"
                label={messages('newFolder')}
                onClick={() => {
                    if (workspaceId === null) {
                        return;
                    }

                    unfold();
                    fireAndForget(createDocFolder(workspaceId, messages('newFolder')));
                }}
                size="sm"
            />
        </span>
    );
}
