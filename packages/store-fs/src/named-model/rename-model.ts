import { assertModelName, childPath, modelFileName } from '@mandor/schema';
import { withRefRenamed } from '@mandor/validate';

import { NameTakenError } from '../collection/name-taken-error.js';
import { applyAllOrNone, type DiskStep } from '../disk/all-or-none.js';
import { atomicWrite } from '../disk/atomic-write.js';
import { documentTextWith } from '../disk/document-text.js';
import { FileReadError } from '../disk/file-read-error.js';
import { fileExists } from '../disk/file-exists.js';
import { renameWithRetry } from '../disk/rename-with-retry.js';
import { renameInTreeLevel } from '../tree/tree-order.js';
import { folderOfTreeFile, posixRelative, treeFileAt, treeLevelFile } from '../tree/tree-path.js';
import { type CallingFile, callingFiles } from './calling-files.js';
import { claimFollowed } from './claim-followed.js';
import { isModelNameTaken } from './model-names.js';
import { type ModelUse, usesOf } from './model-uses.js';
import { ModelRenameError } from './model-rename-error.js';
import { modelsSpace } from './models-space.js';

/** The text of a file once its calls to `from` call `to`, and the claim of an import with them. */
function renamedText(calling: CallingFile, from: string, to: string): string {
    const { calls, document } = calling;

    for (const { node } of calls) {
        node.value = withRefRenamed(node.value, from, to);
    }

    return claimFollowed(calling, documentTextWith(document, {}));
}

/** The file a model has now, and where its folder is. A model that is not there is refused. */
async function standingFile(root: string, workspaceId: string, name: string) {
    const space = modelsSpace(root, workspaceId);
    const fileName = modelFileName(name);
    const folder = folderOfTreeFile(space, fileName);
    const file = treeFileAt(space, childPath(folder, fileName));

    if (!(await fileExists(file))) {
        throw new FileReadError({ path: file, message: `no model is called ${name}` });
    }

    return { space, folder, file, fileName };
}

/** Writing a new text over a file that called the model, or its old one back. */
function rewriteOf(calling: CallingFile, from: string, to: string): DiskStep {
    const text = renamedText(calling, from, to);

    return {
        file: calling.path,
        apply: () => atomicWrite(calling.file, text),
        revert: () => atomicWrite(calling.file, calling.text),
    };
}

/** What a rename did: the uses it rewrote, and the scripts that still write the old name. */
export type ModelRenamed = { renamed: number; review: ModelUse[] };

function renamedOf(calling: readonly CallingFile[]): ModelRenamed {
    const uses = usesOf(calling);

    return {
        renamed: uses.filter((use) => use.rewritten).flatMap((use) => use.at).length,
        review: uses.filter((use) => !use.rewritten),
    };
}

/**
 * Gives a model another name and makes every schema of the workspace call it by it. The new name
 * is refused before anything is written, and every new text is made before the first one lands.
 * A file that does not let itself be written undoes the whole rename: `ModelRenameError`.
 */
export async function renameModel(
    root: string,
    workspaceId: string,
    from: string,
    to: string,
): Promise<ModelRenamed> {
    assertModelName(to);

    if (from === to) {
        return { renamed: 0, review: [] };
    }

    const { space, folder, file, fileName } = await standingFile(root, workspaceId, from);
    const sameButCase = from.toLowerCase() === to.toLowerCase();

    if (!sameButCase && (await isModelNameTaken(space, to))) {
        throw new NameTakenError(to);
    }

    const calling = await callingFiles(root, workspaceId, from);
    const rewrites = calling
        .filter((each) => each.calls.length > 0)
        .map((each) => rewriteOf(each, from, to));
    const toName = modelFileName(to);
    const toFile = treeFileAt(space, childPath(folder, toName));
    const named: DiskStep = {
        file: posixRelative(root, file),
        apply: () => renameWithRetry(file, toFile),
        revert: () => renameWithRetry(toFile, file),
    };
    const placed: DiskStep = {
        file: posixRelative(root, treeLevelFile(space, folder)),
        apply: () => renameInTreeLevel(space, folder, fileName, toName),
    };
    const stopped = await applyAllOrNone([rewrites, [named], [placed]]);

    if (stopped !== undefined) {
        throw new ModelRenameError(stopped);
    }

    return renamedOf(calling);
}
