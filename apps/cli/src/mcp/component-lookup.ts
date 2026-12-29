import { childPath, isModelName } from '@mandor/schema';
import {
    type Component,
    componentFileName,
    type ComponentKind,
    contentHashOf,
    folderOfComponent,
    modelLevelFile,
    modelPlaces,
    repoRelative,
} from '@mandor/store-fs';

import { componentNames } from '../named-model/model-names.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { lineIdOf } from './line-id.js';
import { MODEL_LINES } from './tree-lines.js';

/** What a sentence an agent reads calls each kind of what the tree of models files. */
const WORDS: Record<ComponentKind, string> = { model: 'model', response: 'shared response' };

/** The pathspecs of the file of a model or response and of the order of its level. */
export function componentPaths(
    root: string,
    workspaceId: string,
    component: Component,
    folder = folderOfComponent(root, workspaceId, component),
): string[] {
    return [
        ...modelPlaces(root, workspaceId, childPath(folder, componentFileName(component))),
        repoRelative(root, modelLevelFile(root, workspaceId, folder)),
    ];
}

/** Refuses a name nothing of that kind goes by in the workspace, saying where the names are. */
export async function assertThere(
    { repo, workspace }: FoundWorkspace,
    { kind, name }: Component,
): Promise<void> {
    const names = await componentNames(repo.root, workspace.id, kind);

    if (!names.includes(name)) {
        throw new Error(
            `There is no ${WORDS[kind]} named "${name}" in this workspace. list_models gives the names there are.`,
        );
    }
}

/** Refuses a new name before anything is written: one no file can take, or another's. */
export async function assertFreeName(
    root: string,
    workspaceId: string,
    { kind, name: from }: Component,
    to: string,
): Promise<void> {
    if (!isModelName(to)) {
        throw new Error(
            `"${to}" is no name of a ${WORDS[kind]}: letters, digits, ".", "_" and "-", never a dot first.`,
        );
    }

    const names = await componentNames(root, workspaceId, kind);
    const others = names.filter((name) => name !== from);

    if (others.some((name) => name.toLowerCase() === to.toLowerCase())) {
        throw new Error(`A ${WORDS[kind]} is already named "${to}".`);
    }
}

/**
 * What a write of a model or response answers: its id, its name and the hash of what it holds
 * now. A write that knows its folder says it, so the tree is not walked for it.
 */
export async function componentAnswer(
    root: string,
    workspaceId: string,
    component: Component,
    folder = folderOfComponent(root, workspaceId, component),
) {
    const path = childPath(folder, componentFileName(component));
    const text = await MODEL_LINES.text(root, workspaceId, path);
    const id = lineIdOf(MODEL_LINES, workspaceId, path);

    return { id, name: component.name, hash: contentHashOf(text) };
}
