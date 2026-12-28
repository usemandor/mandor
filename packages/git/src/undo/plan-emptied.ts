import type { ChangedFile } from '../history/history-entry.js';
import { CONTAINER_KINDS, folderOf, subjectKindOf } from '../history/subject-kind.js';
import { trackedAndNew } from '../repo/tracked-and-new.js';
import type { UndoPlan } from './undo-plan.js';

/**
 * A workspace, a collection or a folder that leaves takes its list of order with it. Anything
 * else still in it that stays would be left on disk with nothing to show it: answers the files
 * of the things that hold such a file, which cannot leave.
 */
export async function planEmptied(
    root: string,
    plan: UndoPlan,
    files: readonly ChangedFile[],
): Promise<ChangedFile[]> {
    const leaving = files.filter(
        (file) => plan.deletes.has(file.path) && CONTAINER_KINDS.has(subjectKindOf(file.path)),
    );
    const inside = await trackedAndNew(
        root,
        leaving.map((file) => folderOf(file.path)),
    );
    const staying = inside.filter((path) => !plan.deletes.has(path));

    for (const path of staying.filter((each) => subjectKindOf(each) === 'order')) {
        plan.writes.delete(path);
        plan.checkout.delete(path);
        plan.deletes.add(path);
    }

    const held = staying.filter((path) => subjectKindOf(path) !== 'order');

    return leaving.filter((file) =>
        held.some((path) => path.startsWith(`${folderOf(file.path)}/`)),
    );
}
