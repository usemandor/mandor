import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { judge } from './picture.mjs';

async function bytesOrNothing(path) {
    try {
        return await readFile(path);
    } catch {
        return null;
    }
}

/**
 * Writes a picture under `out` only when it shows something else than the one in the tree, so a
 * run leaves behind exactly what changed. Answers what happened to it.
 */
export async function keep(page, { shot, file, out }) {
    const type = file.endsWith('.webp') ? 'webp' : 'png';
    const kept = await bytesOrNothing(resolve(file));
    const { changed, pixels, bytes } = await judge(page, { kept, shot, type });

    if (changed) {
        const target = join(out, file);

        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, bytes);
    }

    return { file, changed, pixels, added: kept === null };
}
