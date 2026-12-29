import type { ModelNode } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { useEffect, useState } from 'react';

import { componentUses, type ComponentNames } from '../lib/component-uses.js';
import { modelsWithin, responsesWithin } from '../lib/model-nodes.js';
import { usesOutside } from '../lib/uses-outside.js';

/** In how many places the components about to be deleted are used, outside those deleted. */
export function useDoomedUses(workspaceId: string, doomed: readonly ModelNode[]): number {
    const names: ComponentNames = {
        models: doomed.flatMap(modelsWithin).map((model) => model.name),
        responses: doomed.flatMap(responsesWithin).map((response) => response.name),
    };
    const asked = JSON.stringify(names);
    const [used, setUsed] = useState({ asked: '', count: 0 });

    useEffect(() => {
        let active = true;
        const wanted = JSON.parse(asked) as ComponentNames;

        if (wanted.models.length + wanted.responses.length > 0) {
            fireAndForget(
                componentUses(workspaceId, wanted).then((uses) => {
                    if (active) {
                        const count = usesOutside(uses, wanted.models, wanted.responses);

                        setUsed({ asked, count });
                    }
                }),
            );
        }

        return () => {
            active = false;
        };
    }, [workspaceId, asked]);

    return used.asked === asked ? used.count : 0;
}
