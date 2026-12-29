import { isModelName, isResponseName, type ModelNode } from '@mandor/schema';

import { modelNames, responseNames, type ComponentKind } from './model-nodes.js';

/** Why a name cannot be given to a model or a shared response. */
export type NameRefusal = 'invalidName' | 'takenName' | 'takenResponseName';

type Naming = {
    valid: (name: string) => boolean;
    names: (nodes: readonly ModelNode[]) => string[];
    taken: NameRefusal;
};

const NAMING: Record<ComponentKind, Naming> = {
    model: { valid: isModelName, names: modelNames, taken: 'takenName' },
    response: { valid: isResponseName, names: responseNames, taken: 'takenResponseName' },
};

/** Why `draft` cannot name the component called `current`, or nothing when it can. */
export function nameRefusal(
    nodes: readonly ModelNode[],
    current: string,
    draft: string,
    kind: ComponentKind = 'model',
): NameRefusal | undefined {
    const { names, taken, valid } = NAMING[kind];

    if (draft === current) {
        return undefined;
    }

    if (!valid(draft)) {
        return 'invalidName';
    }

    const worn = names(nodes).some(
        (name) => name !== current && name.toLowerCase() === draft.toLowerCase(),
    );

    return worn ? taken : undefined;
}
