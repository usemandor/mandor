import { openResourceTab, originName, shellStore } from '@mandor/shell';

import type { OpenModelOptions } from './open-model.js';
import { responseResource } from './response-resource.js';

/**
 * Shows the shared response of a name in the centre, as a model is shown. Answers the resource of
 * the tab, and nothing when no workspace is open to show it in.
 */
export function openResponse(name: string, options: OpenModelOptions = {}): string | undefined {
    const { workspaceId = shellStore.getState().activeWorkspaceId, aside, preview } = options;

    if (workspaceId === null) {
        return undefined;
    }

    const resource = responseResource(originName(), workspaceId, name);

    openResourceTab({
        kind: 'response',
        resource,
        aside: aside === true,
        preview: preview === true,
    });

    return resource;
}
