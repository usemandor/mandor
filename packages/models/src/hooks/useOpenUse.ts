import { useTab } from '@mandor/shell';
import { use } from 'react';

import type { UseTarget } from '../lib/model-use-groups.js';
import { modelWorkspaceOf } from '../lib/model-resource.js';
import { openUse } from '../lib/open-use.js';
import { ModelUseContext } from '../model-use-actions.js';

/** Opens what uses the model of the tab, beside when asked. */
export function useOpenUse(): (target: UseTarget, aside: boolean) => void {
    const { resource } = useTab();
    const actions = use(ModelUseContext);

    return (target, aside) => {
        if (actions === null) {
            return;
        }

        openUse(target, { actions, aside, workspaceId: modelWorkspaceOf(resource) });
    };
}
