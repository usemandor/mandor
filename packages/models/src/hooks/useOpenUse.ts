import { useTab } from '@mandor/shell';
import { use } from 'react';

import type { UseTarget } from '../lib/model-use-groups.js';
import { modelNameOf, modelWorkspaceOf } from '../lib/model-resource.js';
import { openUse } from '../lib/open-use.js';
import { responseWorkspaceOf } from '../lib/response-resource.js';
import type { UseSpot } from '../lib/spot-of-pointer.js';
import { ModelUseContext } from '../model-use-actions.js';

type OpenUse = (target: UseTarget, spot: UseSpot | undefined, aside: boolean) => void;

/** Opens what uses the component of the tab on one place of it, beside when asked. */
export function useOpenUse(): OpenUse {
    const { resource } = useTab();
    const actions = use(ModelUseContext);

    return (target, spot, aside) => {
        if (actions === null) {
            return;
        }

        openUse(
            target,
            { model: modelNameOf(resource), spot },
            {
                actions,
                aside,
                // The tab is of a model or of a shared response: one of the two answers.
                workspaceId: modelWorkspaceOf(resource) || responseWorkspaceOf(resource),
            },
        );
    };
}
