import type { ModelNode } from '@mandor/schema';
import { drawnChanges, shellStore, type PendingOf } from '@mandor/shell';

import type { ModelChange } from '../models.slice.js';
import { applyModelChange } from './model-changes.js';

/** The tree on screen: the one of the disk with what waits for main done on it. */
export function drawnModels(
    onDisk: ModelNode[],
    pending: readonly PendingOf<ModelChange>[],
): { nodes: ModelNode[] } {
    const open = shellStore.getState().activeWorkspaceId;

    return { nodes: drawnChanges(onDisk, open, pending, applyModelChange) };
}
