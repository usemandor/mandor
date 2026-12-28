import { ChangedOnDiskError } from './changed-on-disk-error.js';
import { contentHashOf } from './content-hash.js';
import { readTextOrNull } from './read-text.js';

/**
 * The text of a file, as long as it is still the one read before: the first half of an edit over
 * what someone read earlier. A file gone counts as changed. Asked in the turn of the repo, nothing
 * the app, the command line or an agent writes lands between this read and the write that follows;
 * a person with an editor of their own still can, in the time of one write.
 */
export async function unchangedText(path: string, expectedHash: string): Promise<string> {
    const text = await readTextOrNull(path);

    if (text === null || contentHashOf(text) !== expectedHash) {
        throw new ChangedOnDiskError(path);
    }

    return text;
}
