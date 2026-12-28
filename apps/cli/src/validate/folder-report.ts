import { join } from 'node:path';

import { readGivenFile } from '../cli/read-given-path.js';
import { UsageError } from '../cli/usage-error.js';
import type { UnreadableFile } from '../repos/unreadable-files.js';
import { unreadableInRepo } from './unreadable-in-repo.js';
import { workspaceFilesIn } from './workspace-files.js';
import { type FileReport, workspaceFileReport } from './workspace-file-report.js';

/**
 * What `mandor validate` finds of a folder, as `--json` prints it: each workspace file in it, by
 * its place, and, in a folder with a `mandor.yaml`, the stored files that cannot be read.
 */
export type FolderReport = {
    reportVersion: 1;
    valid: boolean;
    files: (FileReport & { file: string })[];
    unreadable: UnreadableFile[];
};

/** What the folder is asked about: where it is, as written, and how strict. */
type Asked = { folder: string; written: string; strict: boolean; signal: AbortSignal };

/** Everything there is to check in a folder; one with nothing of either kind is a mistake. */
export async function folderReport(asked: Asked): Promise<FolderReport> {
    const { folder, written, strict, signal } = asked;
    const names = await workspaceFilesIn(folder);
    const unreadable = await unreadableInRepo(folder);
    const files: FolderReport['files'] = [];

    if (names.length === 0 && unreadable === null) {
        throw new UsageError(
            `validate found nothing to check in "${written}": no *.mandor.yaml file and no mandor.yaml.`,
        );
    }

    // One at a time: a folder of exports must not be held in memory all at once.
    for (const file of names) {
        const { text } = await readGivenFile('validate', join(folder, file), signal);

        files.push({ file, ...workspaceFileReport(text, strict) });
    }

    signal.throwIfAborted();

    const valid = files.every((each) => each.valid) && (unreadable?.length ?? 0) === 0;

    return { reportVersion: 1, valid, files, unreadable: unreadable ?? [] };
}
