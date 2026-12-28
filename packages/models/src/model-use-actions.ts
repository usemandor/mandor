import { createContext } from 'react';

import type { UseTarget } from './lib/model-use-groups.js';

/** Where a use is asked to open: in which workspace, and whether beside. */
type Asked = { workspaceId: string; aside: boolean };

/** A use in an item of a collection, whose tab is of the app. */
export type ItemUse = Omit<Extract<UseTarget, { kind: 'item' }>, 'kind'> & Asked;

/** A use in a collection or a folder, whose tab is of the app. */
type FolderUse = Omit<Extract<UseTarget, { kind: 'folder' }>, 'kind'> & Asked;

/**
 * How the app opens what uses a model: items, folders and connections are of features this one
 * does not import. An app without connections brings no way to open one.
 */
export type ModelUseActions = {
    onOpenItem: (use: ItemUse) => void;
    onOpenFolder: (use: FolderUse) => void;
    onOpenConnection?: ((workspaceId: string, id: string, aside: boolean) => void) | undefined;
    /** The mark a kind of item wears when its file writes none, by the kind. */
    unwrittenMarks?: Readonly<Record<string, string>> | undefined;
};

export const ModelUseContext = createContext<ModelUseActions | null>(null);
