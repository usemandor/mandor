import { createContext } from 'react';

import type { UseTarget } from './lib/model-use-groups.js';

/** A use whose tab is of the app: an item of a collection, or a connection. */
export type ItemUse = Omit<Extract<UseTarget, { kind: 'item' }>, 'kind'> & { workspaceId: string };

/**
 * How the app opens what uses a model: an item and a connection are of features this one does not
 * import. An app without connections brings no way to open one.
 */
export type ModelUseActions = {
    onOpenItem: (use: ItemUse) => void;
    onOpenConnection?: ((workspaceId: string, id: string) => void) | undefined;
    /** The mark a kind of item wears when its file writes none, by the kind. */
    unwrittenMarks?: Readonly<Record<string, string>> | undefined;
};

export const ModelUseContext = createContext<ModelUseActions | null>(null);
