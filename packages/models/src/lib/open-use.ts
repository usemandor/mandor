import type { ModelUseActions } from '../model-use-actions.js';
import { arriveAt } from './arrive-at.js';
import type { UseTarget } from './model-use-groups.js';
import { openModel } from './open-model.js';
import { openResponse } from './open-response.js';
import type { UseSpot } from './spot-of-pointer.js';

type Opening = { actions: ModelUseActions; aside: boolean; workspaceId: string };

/** Each opens the thing and answers who its parts belong to; nothing when it could not. */
type Openers = {
    [Kind in UseTarget['kind']]: (
        target: Extract<UseTarget, { kind: Kind }>,
        opening: Opening,
        spot: UseSpot | undefined,
    ) => string | undefined;
};

const OPENERS: Openers = {
    item: ({ path, itemKind }, { actions, aside, workspaceId }, spot) => {
        const section = spot?.section;
        const example = spot?.example;

        if (example !== undefined && actions.onOpenExample !== undefined) {
            return actions.onOpenExample({ workspaceId, path, example, section, aside });
        }

        return actions.onOpenItem({ workspaceId, path, itemKind, section, aside });
    },
    folder: ({ path }, { actions, aside, workspaceId }, spot) =>
        actions.onOpenFolder({ workspaceId, path, section: spot?.section, aside }),
    connection: ({ id }, { actions, aside, workspaceId }, spot) =>
        actions.onOpenConnection?.({ workspaceId, id, section: spot?.section, aside }),
    model: ({ name }, { aside, workspaceId }) => openModel(name, { workspaceId, aside }),
    response: ({ name }, { aside, workspaceId }) => openResponse(name, { workspaceId, aside }),
};

/**
 * Opens the thing a use is in and takes it to one place of it that calls the model. A place no
 * part of a tab paints opens the thing and goes no further.
 */
export function openUse(
    target: UseTarget,
    { model, spot }: { model: string; spot: UseSpot | undefined },
    opening: Opening,
): void {
    const open = OPENERS[target.kind] as (
        target: UseTarget,
        opening: Opening,
        spot: UseSpot | undefined,
    ) => string | undefined;
    const resource = open(target, opening, spot);

    if (resource !== undefined && spot !== undefined) {
        arriveAt(resource, model, spot);
    }
}
