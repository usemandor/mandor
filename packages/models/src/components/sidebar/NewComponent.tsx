import { AddMenu, useShellStore, useUnfoldSection } from '@mandor/shell';

import { ComponentAddItems } from './ComponentAddItems.js';

/** Makes a model, a shared response or a folder, from the header of the section. */
export function NewComponent() {
    const workspaceId = useShellStore((state) => state.activeWorkspaceId);
    const unfold = useUnfoldSection();

    if (workspaceId === null) {
        return null;
    }

    return (
        <AddMenu tabIndex={0}>
            <ComponentAddItems folder="" onMake={unfold} workspaceId={workspaceId} />
        </AddMenu>
    );
}
