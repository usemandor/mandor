import type { WorkspaceEntries } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { modelEntries } from './model-entries.js';

/** The models the search of a workspace finds: the ones the store holds. */
export const workspaceModelEntries: WorkspaceEntries = (origin, workspaceId) =>
    modelEntries(modelsStore.getState().nodes, origin, workspaceId);
