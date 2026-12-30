import { openResourceTab, originName, shellStore } from '@mandor/shell';

import { modelResource } from './model-resource.js';

/**
 * How a model is asked for. `aside` puts it in the group beside; `preview` only looks at it, in
 * the tab the group keeps for a look. The workspace is the open one unless another is said.
 */
export type OpenModelOptions = { aside?: boolean; preview?: boolean; workspaceId?: string };

/**
 * Shows the model of a name in the centre: one tab, asked again it comes forward. Answers the
 * resource of the tab, and nothing when no workspace is open to show it in.
 */
export function openModel(name: string, options: OpenModelOptions = {}): string | undefined {
    const { workspaceId = shellStore.getState().activeWorkspaceId, aside, preview } = options;

    if (workspaceId === null) {
        return undefined;
    }

    const resource = modelResource(originName(), workspaceId, name);

    openResourceTab({
        kind: 'model',
        resource,
        aside: aside === true,
        preview: preview === true,
    });

    return resource;
}
