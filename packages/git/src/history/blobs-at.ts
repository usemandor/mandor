import { run } from '../git/run.js';
import { pathParts } from '../repo/path-parts.js';
import { pathsOf } from '../repo/paths-of.js';

/** The blob each of `paths` had in one change, by path; one that was not there is left out. */
export async function blobsAt(
    root: string,
    rev: string,
    paths: readonly string[],
): Promise<Map<string, string>> {
    const blobs = new Map<string, string>();

    for (const part of pathParts([...new Set(paths)])) {
        const listed = await run(['ls-tree', '-z', rev, '--', ...part], root);

        for (const record of pathsOf(listed)) {
            // `<mode> <type> <blob>`, a tab and the path.
            const tab = record.indexOf('\t');
            const meta = record.slice(0, tab);

            blobs.set(record.slice(tab + 1), meta.slice(meta.lastIndexOf(' ') + 1));
        }
    }

    return blobs;
}
