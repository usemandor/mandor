import { createContext } from 'react';

import type { UseTarget } from './lib/model-use-groups.js';

/** Where a use is asked to open: in which workspace, on which section, and whether beside. */
type Asked = { workspaceId: string; section: string | undefined; aside: boolean };

/** A use in an item of a collection, whose tab is of the app. */
export type ItemUse = Omit<Extract<UseTarget, { kind: 'item' }>, 'kind'> & Asked;

/** A use in one example of a request. */
export type ExampleUse = Asked & { path: string; example: string };

/** A use in a collection or a folder, whose tab is of the app. */
export type FolderUse = Omit<Extract<UseTarget, { kind: 'folder' }>, 'kind'> & Asked;

/** A use in the settings of a connection. */
export type ConnectionUse = Omit<Extract<UseTarget, { kind: 'connection' }>, 'kind'> & Asked;

/**
 * How the app opens what uses a model: items, examples, folders and connections are of features
 * this one does not import. Each answers the resource whose parts it opened, so the place of the
 * call can be reached in it. An app without examples or connections brings no way to open one.
 */
export type ModelUseActions = {
    onOpenItem: (use: ItemUse) => string | undefined;
    onOpenFolder: (use: FolderUse) => string | undefined;
    onOpenExample?: ((use: ExampleUse) => string | undefined) | undefined;
    onOpenConnection?: ((use: ConnectionUse) => string | undefined) | undefined;
    /** The mark a kind of item wears when its file writes none, by the kind. */
    unwrittenMarks?: Readonly<Record<string, string>> | undefined;
};

export const ModelUseContext = createContext<ModelUseActions | null>(null);
