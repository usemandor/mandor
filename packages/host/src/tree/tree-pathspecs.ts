import { childPath } from '@mandor/schema';
import { repoRelative, workspaceFile } from '@mandor/store-fs';

import { nameOnDisk } from '../repo/name-on-disk.js';

/** Where a tree of a workspace keeps the order of a level, and the files of one of its lines. */
type TreeFiles = {
    levelFile: (root: string, workspaceId: string, folder: string) => string;
    lineFiles: (root: string, workspaceId: string, path: string) => readonly string[];
};

/** The pathspecs of a tree of a workspace, the docs or the models. */
export type TreePathspecs = {
    /** The pathspec of the file that keeps the order of a level. */
    levelPlace: (root: string, workspaceId: string, folder: string) => string;
    /** The pathspec of a line of the tree, whether it is there yet or not. */
    linePlace: (root: string, workspaceId: string, folder: string, key: string) => string;
    /** The name of a folder as the history reads it: the top goes by its workspace. */
    holderName: (root: string, workspaceId: string, folder: string) => Promise<string>;
};

export function treePathspecs({ levelFile, lineFiles }: TreeFiles): TreePathspecs {
    function levelPlace(root: string, workspaceId: string, folder: string): string {
        return repoRelative(root, levelFile(root, workspaceId, folder));
    }

    function linePlace(root: string, workspaceId: string, folder: string, key: string): string {
        return lineFiles(root, workspaceId, childPath(folder, key)).join('');
    }

    function holderName(root: string, workspaceId: string, folder: string): Promise<string> {
        const file =
            folder === ''
                ? repoRelative(root, workspaceFile(root, workspaceId))
                : levelPlace(root, workspaceId, folder);

        return nameOnDisk(root, file);
    }

    return { levelPlace, linePlace, holderName };
}
