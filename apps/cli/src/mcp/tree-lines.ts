import {
    createDocFolder,
    createModelFolder,
    deleteDocFolder,
    deleteModelFolder,
    docLevelFile,
    docPlaces,
    modelLevelFile,
    modelPlaces,
    moveDocNode,
    moveModelNode,
    readDocAt,
    readDocTree,
    readModelAt,
    readModelTree,
} from '@mandor/store-fs';

/** A line of the tree of the docs or of the models: a folder, or what a file of it holds. */
export type TreeLine = { path: string; title: string } & (
    | { kind: 'folder'; children: TreeLine[] }
    | {
          kind: 'doc' | 'model';
          name: string;
          description?: string | undefined;
          duplicate?: true | undefined;
      }
);

export type LeafLine = TreeLine & { kind: 'doc' | 'model' };

/**
 * What the tools need of a tree of files with folders. The docs and the models are two of the
 * same shape, so an agent finds, moves and groups them in the same way.
 */
export type LineTree = {
    /** What an id of the tree carries after its workspace; `_` is in no id of a collection. */
    marker: '_docs' | '_models';
    leaf: LeafLine['kind'];
    listTool: 'list_docs' | 'list_models';
    deleteTool: 'delete_doc' | 'delete_model';
    /** What a listing says of a leaf besides its id and hash. */
    told: (line: LeafLine) => object;
    read: (root: string, workspaceId: string) => Promise<TreeLine[]>;
    /** The text of the file of a leaf, by its path of the tree. */
    text: (root: string, workspaceId: string, path: string) => Promise<string>;
    createFolder: (
        root: string,
        workspaceId: string,
        parent: string,
        folder: { id: string; name: string },
    ) => Promise<string>;
    deleteFolder: (root: string, workspaceId: string, path: string) => Promise<void>;
    /** The pathspecs of files or folders of the tree. */
    places: (root: string, workspaceId: string, ...paths: string[]) => string[];
    levelFile: (root: string, workspaceId: string, folder: string) => string;
    move: (
        root: string,
        workspaceId: string,
        move: { from: string; parent: string; before: string | null },
    ) => Promise<string>;
};

export const DOC_LINES: LineTree = {
    marker: '_docs',
    leaf: 'doc',
    listTool: 'list_docs',
    deleteTool: 'delete_doc',
    told: ({ name, title }) => ({ name, title }),
    read: readDocTree,
    text: readDocAt,
    createFolder: createDocFolder,
    deleteFolder: deleteDocFolder,
    places: docPlaces,
    levelFile: docLevelFile,
    move: moveDocNode,
};

export const MODEL_LINES: LineTree = {
    marker: '_models',
    leaf: 'model',
    listTool: 'list_models',
    deleteTool: 'delete_model',
    told: ({ name, description }) => ({
        name,
        ...(description === undefined ? {} : { description }),
    }),
    read: readModelTree,
    text: readModelAt,
    createFolder: createModelFolder,
    deleteFolder: deleteModelFolder,
    places: modelPlaces,
    levelFile: modelLevelFile,
    move: moveModelNode,
};

/** A map and not an object: the marker comes from what an agent wrote. */
const TREES: ReadonlyMap<string, LineTree> = new Map(
    [DOC_LINES, MODEL_LINES].map((lines) => [lines.marker, lines]),
);

/** The tree an id is of, or nothing for one of the collections. */
export function lineTreeOf(id: string): LineTree | undefined {
    return TREES.get(id.split('/')[1] ?? '');
}
