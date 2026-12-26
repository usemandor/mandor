import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { dropStage, landStage, openStage } from '@mandor/store-fs';

import { rememberLanded } from '../../../src/repo/landed-folders.js';

/**
 * Brings a folder in as an import does: put together in a stage and moved whole into its place,
 * so the disk dates it after all it holds. Written where it stands, a file can be the newer one.
 */
export async function landFiles(
    root: string,
    folder: string,
    files: Readonly<Record<string, string>>,
): Promise<void> {
    const stage = await openStage(root);

    for (const [name, text] of Object.entries(files)) {
        const file = join(stage.new, folder, name);

        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, text, 'utf8');
    }

    await landStage(root, stage, [folder]);
    await dropStage(stage);
    await rememberLanded(root, [folder]);
}
