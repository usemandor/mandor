import type { ModelUseActions } from '../model-use-actions.js';
import type { UseTarget } from './model-use-groups.js';
import { openModel } from './open-model.js';

type Opening = { actions: ModelUseActions; aside: boolean; workspaceId: string };

type Openers = {
    [Kind in UseTarget['kind']]: (
        target: Extract<UseTarget, { kind: Kind }>,
        opening: Opening,
    ) => void;
};

const OPENERS: Openers = {
    item: ({ path, itemKind, section }, { actions, aside, workspaceId }) => {
        actions.onOpenItem({ workspaceId, path, itemKind, section, aside });
    },
    folder: ({ path, section }, { actions, aside, workspaceId }) => {
        actions.onOpenFolder({ workspaceId, path, section, aside });
    },
    connection: ({ id }, { actions, aside, workspaceId }) => {
        actions.onOpenConnection?.(workspaceId, id, aside);
    },
    model: ({ name }, { aside, workspaceId }) => {
        openModel(name, { workspaceId, aside });
    },
};

/** Opens the thing a use is in, on the part of it that calls the model. */
export function openUse(target: UseTarget, opening: Opening): void {
    const open = OPENERS[target.kind] as (target: UseTarget, opening: Opening) => void;

    open(target, opening);
}
