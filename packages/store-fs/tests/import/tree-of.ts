import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

/** Every file of a repo, the private folder left out, by its path and with what it says. */
export async function treeOf(root: string): Promise<Record<string, string>> {
    const entries = await readdir(root, { recursive: true, withFileTypes: true });
    const files = entries
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
        .map((file) => [relative(root, file).split(sep).join('/'), file] as const)
        .filter(([path]) => !path.startsWith('.mandor/'))
        .toSorted(([left], [right]) => left.localeCompare(right, 'en'));
    const read = files.map(async ([path, file]) => [path, await readFile(file, 'utf8')] as const);

    return Object.fromEntries(await Promise.all(read));
}
