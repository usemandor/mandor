import { changeTexts, type ChangeTexts } from './change-texts.js';
import { unitFiles } from './unit-files.js';

/**
 * The text of one thing of a change before and after, or null when the change has no such file.
 * A moved one reads from where it was to where it is.
 */
export async function fileTexts(root: string, id: string, at: number): Promise<ChangeTexts | null> {
    const files = await unitFiles(root, id, at);
    const [first] = files;
    const last = files.at(-1);

    if (first === undefined || last === undefined) {
        return null;
    }

    // Read as one file: a secret marked on either side is then taken out of both.
    return changeTexts(root, { ...last, before: first.before });
}
