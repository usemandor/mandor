import type { ModelNode } from '@mandor/schema';
import { bridge, fireAndForget } from '@mandor/shell';
import { useEffect, useState } from 'react';

import { modelsWithin } from '../lib/model-nodes.js';
import { usesOutside } from '../lib/uses-outside.js';

/** In how many places the models about to be deleted are used, outside those deleted. */
export function useDoomedUses(workspaceId: string, doomed: readonly ModelNode[]): number {
    const names = doomed.flatMap(modelsWithin).map((model) => model.name);
    const asked = names.join('\n');
    const [used, setUsed] = useState({ asked: '', count: 0 });

    useEffect(() => {
        let active = true;

        if (asked !== '') {
            const wanted = asked.split('\n');

            fireAndForget(
                Promise.all(wanted.map((name) => bridge.model.uses({ workspaceId, name }))).then(
                    (results) => {
                        const uses = results.flatMap((each) => (each.ok ? each.value : []));

                        if (active) {
                            setUsed({ asked, count: usesOutside(uses, wanted) });
                        }
                    },
                ),
            );
        }

        return () => {
            active = false;
        };
    }, [workspaceId, asked]);

    return used.asked === asked ? used.count : 0;
}
