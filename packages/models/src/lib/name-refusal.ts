import { isModelName, type ModelNode } from '@mandor/schema';

import { modelNames } from './model-nodes.js';

/** Why a name cannot be given to a model. */
export type NameRefusal = 'invalidName' | 'takenName';

/** Why `draft` cannot name the model called `current`, or nothing when it can. */
export function nameRefusal(
    nodes: readonly ModelNode[],
    current: string,
    draft: string,
): NameRefusal | undefined {
    if (draft === current) {
        return undefined;
    }

    if (!isModelName(draft)) {
        return 'invalidName';
    }

    const taken = modelNames(nodes).some(
        (name) => name !== current && name.toLowerCase() === draft.toLowerCase(),
    );

    return taken ? 'takenName' : undefined;
}
