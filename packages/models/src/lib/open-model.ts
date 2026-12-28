import { openResourceTab, originName, shellStore } from '@mandor/shell';

import { modelResource } from './model-resource.js';

/**
 * How a model is asked for. `aside` puts it in the group beside; `preview` only looks at it, in
 * the tab the group keeps for a look. The workspace is the open one unless another is said.
 */
export type OpenModelOptions = { aside?: boolean; preview?: boolean; workspaceId?: string };

/** Shows the model of a name in the centre: one tab, asked again it comes forward. */
export function openModel(name: string, options: OpenModelOptions = {}): void {
    const { workspaceId = shellStore.getState().activeWorkspaceId, aside, preview } = options;

    if (workspaceId === null) {
        return;
    }

    openResourceTab({
        kind: 'model',
        resource: modelResource(originName(), workspaceId, name),
        aside: aside === true,
        preview: preview === true,
    });
}
