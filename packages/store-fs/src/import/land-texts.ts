import { mkdir } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

import { writeStagedFile } from '../disk/atomic-write.js';
import { inGroups } from '../disk/in-groups.js';
import { withOpenFileSlot } from '../disk/open-file-slot.js';
import { dropStage, openStage, type ImportStage } from './import-stage.js';
import { landStage } from './land-stage.js';
import { LANDING_DISK, type LandingDisk } from './landing-disk.js';

/** What a file of the repo is to say. */
export type FileText = { file: string; text: string };

async function staged(stage: ImportStage, path: string, text: string): Promise<void> {
    const at = join(stage.new, path);

    await mkdir(dirname(at), { recursive: true });
    await withOpenFileSlot(() => writeStagedFile(at, text, true));
}

/**
 * Rewrites many files as one change. They are put together apart and land by renames under a
 * journal, the way an import does: a refusal leaves all of them as they were, and a cut is undone
 * when the origin opens again. Run in the turn of the repo.
 */
export async function landTexts(
    root: string,
    texts: readonly FileText[],
    disk: LandingDisk = LANDING_DISK,
): Promise<void> {
    if (texts.length === 0) {
        return;
    }

    const stage = await openStage(root);
    const places = texts.map(({ file, text }) => ({ path: relative(root, file), text }));

    try {
        await inGroups(places, ({ path, text }) => staged(stage, path, text));
        await landStage(
            root,
            stage,
            places.map(({ path }) => path),
            disk,
        );
    } finally {
        await dropStage(stage);
    }
}
