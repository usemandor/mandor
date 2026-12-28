import { assertModelName, childPath, modelFileName } from '@mandor/schema';
import { withRefRenamed } from '@mandor/validate';

import { NameTakenError } from '../collection/name-taken-error.js';
import { atomicWrite } from '../disk/atomic-write.js';
import { documentTextWith } from '../disk/document-text.js';
import { FileReadError } from '../disk/file-read-error.js';
import { fileExists } from '../disk/file-exists.js';
import { renameWithRetry } from '../disk/rename-with-retry.js';
import { renameInTreeLevel } from '../tree/tree-order.js';
import { folderOfTreeFile, treeFileAt } from '../tree/tree-path.js';
import { type CallingFile, callingFiles } from './calling-files.js';
import { isModelNameTaken } from './model-names.js';
import { modelsSpace } from './models-space.js';

/** The text of a file once its calls to `from` call `to`. */
function renamedText({ calls, document }: CallingFile, from: string, to: string): string {
    for (const { node } of calls) {
        node.value = withRefRenamed(node.value, from, to);
    }

    return documentTextWith(document, {});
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

/**
 * Gives a model another name and makes every schema of the workspace call it by it. The new name
 * is refused before anything is written; every new text is made before the first one lands.
 */
export async function renameModel(
    root: string,
    workspaceId: string,
    from: string,
    to: string,
): Promise<void> {
    assertModelName(to);

    if (from === to) {
        return;
    }

    const { space, folder, file, fileName } = await standingFile(root, workspaceId, from);
    const sameButCase = from.toLowerCase() === to.toLowerCase();

    if (!sameButCase && (await isModelNameTaken(space, to))) {
        throw new NameTakenError(to);
    }

    const calling = await callingFiles(root, workspaceId, from);
    const rewritten = calling.map((each) => [each.file, renamedText(each, from, to)] as const);
    const toName = modelFileName(to);

    await Promise.all(rewritten.map(([path, text]) => atomicWrite(path, text)));
    await renameWithRetry(file, treeFileAt(space, childPath(folder, toName)));
    await renameInTreeLevel(space, folder, fileName, toName);
}
