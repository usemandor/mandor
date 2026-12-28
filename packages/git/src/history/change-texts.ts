import { secretSafeSides } from '../undo/secret-safe.js';
import type { ChangedFile } from './history-entry.js';

/** The text of a file before and after a change, null for a side the change had not. */
export type ChangeTexts = { before: string | null; after: string | null };

/**
 * The two texts of a file of a change, as a person may see them: no value of a secret variable
 * is in either. Both are null for a file whose secrets cannot be told apart.
 */
export async function changeTexts(root: string, file: ChangedFile): Promise<ChangeTexts> {
    const sides = await secretSafeSides(root, file, false);

    return {
        before: sides === null || file.before === null ? null : sides.before,
        after: sides === null || file.after === null ? null : sides.after,
    };
}
