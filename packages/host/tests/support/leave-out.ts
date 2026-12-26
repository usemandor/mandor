import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** A start of a name so long that a few hundred files are more than one call of git names. */
export const LONG_STEM = 'note-'.padEnd(100, '-');

/** Writes `count` files no commit holds, as a crash or a closed app leaves them. */
export async function leaveOut(root: string, count: number, stem = 'note-'): Promise<void> {
    await Promise.all(
        Array.from({ length: count }, (_unused, index) =>
            writeFile(join(root, `${stem}${String(index)}.txt`), 'left out\n', 'utf8'),
        ),
    );
}
