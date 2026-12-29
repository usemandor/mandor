import { childPath } from '@mandor/schema';

import { posixRelative, treeFileAt, treeLevelFile } from '../tree/tree-path.js';
import { type Component, componentFileName } from './component.js';
import { componentCalls } from './component-calls.js';
import { standingComponent } from './standing-component.js';

/**
 * What a rename of a model or a shared response rewrites or moves, by its path from the repo: the
 * file as it is and as it will be, the order of its level and everything that calls it. Asked
 * before the rename.
 */
export async function componentRenamePlaces(
    root: string,
    workspaceId: string,
    component: Component,
    to: string,
): Promise<string[]> {
    const { space, folder, file } = await standingComponent(root, workspaceId, component);
    const fileName = componentFileName({ kind: component.kind, name: to });
    const named = treeFileAt(space, childPath(folder, fileName));
    const { rewrites } = await componentCalls(root, workspaceId, component);
    const moved = [file, named, treeLevelFile(space, folder)];
    const rewritten = rewrites.map(({ path }) => path);

    return [...new Set([...moved.map((path) => posixRelative(root, path)), ...rewritten])];
}
