import type { ChangedFile } from '../history/history-entry.js';
import { CONTAINER_KINDS, folderOf, isSetupFile, subjectKindOf } from '../history/subject-kind.js';

/** A file goes with what only makes sense beside it: the SDL of a schema, a moved file's past. */
function companions(file: ChangedFile, chosen: ChangedFile): boolean {
    const pair = chosen.path.replace(/\.yaml$/u, '.graphql');
    const inside =
        CONTAINER_KINDS.has(subjectKindOf(chosen.path)) &&
        chosen.status !== 'modified' &&
        file.status === chosen.status &&
        file.path.startsWith(`${folderOf(chosen.path)}/`);

    return file.path === chosen.path || file.path === pair || inside;
}

/**
 * The files of a change that taking back `paths` means: a workspace, a collection or a folder
 * brings all the change did inside it. Without paths, all the change did but the lists of
 * order, which follow what comes and goes.
 */
export function selectedFiles(
    all: readonly ChangedFile[],
    paths: readonly string[] | undefined,
): ChangedFile[] {
    const files = all.filter((file) => !isSetupFile(file.path));
    const told = files.filter((file) => subjectKindOf(file.path) !== 'order');

    if (paths === undefined) {
        return told.length === 0 ? [...files] : told;
    }

    const chosen = files.filter((file) => paths.includes(file.path));

    return files.filter((file) => chosen.some((each) => companions(file, each)));
}
