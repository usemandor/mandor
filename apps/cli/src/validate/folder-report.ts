import { join } from 'node:path';

import { readGivenFile } from '../cli/read-given-path.js';
import { UsageError } from '../cli/usage-error.js';
import type { UnreadableFile } from '../repos/unreadable-files.js';
import { type MissingModel, missingModels } from './missing-models.js';
import { type MissingResponse, repoExamples } from './repo-examples.js';
import { unreadableInRepo } from './unreadable-in-repo.js';
import { workspaceFilesIn } from './workspace-files.js';
import { type FileReport, workspaceFileReport } from './workspace-file-report.js';
import type { BrokenExample } from './written-examples.js';

/**
 * What `mandor validate` finds of a folder, as `--json` prints it: each workspace file in it, by
 * its place, and, in a folder with a `mandor.yaml`, the stored files that cannot be read, the
 * calls to models and shared responses that are not there and the examples that do not meet their
 * schema. Those calls and those examples are warnings: `--strict` makes them errors.
 */
export type FolderReport = {
    reportVersion: 1;
    valid: boolean;
    files: (FileReport & { file: string })[];
    unreadable: UnreadableFile[];
    missingModels: MissingModel[];
    brokenExamples: BrokenExample[];
    /** The calls to shared responses that are not there; absent when there are none. */
    missingResponses?: MissingResponse[];
};

/** What the folder is asked about: where it is, as written, and how strict. */
type Asked = { folder: string; written: string; strict: boolean; signal: AbortSignal };

/** What is found, before it is judged. */
type Found = Omit<FolderReport, 'reportVersion' | 'valid'>;

/** Whether nothing found is an error; a warning is one only when asked to be strict. */
function isValid(
    { files, unreadable, missingModels, brokenExamples, missingResponses = [] }: Found,
    strict: boolean,
): boolean {
    const warnings = missingModels.length + brokenExamples.length + missingResponses.length;
    const failed = unreadable.length + (strict ? warnings : 0);

    return files.every((each) => each.valid) && failed === 0;
}

/** What the requests and models of a repo say wrong; a folder that is none has neither. */
async function repoFindings(folder: string, isRepo: boolean) {
    if (!isRepo) {
        return { missingModels: [], brokenExamples: [] };
    }

    const models = await missingModels(folder);
    const { brokenExamples, missingResponses } = await repoExamples(folder);

    return {
        missingModels: models,
        brokenExamples,
        ...(missingResponses.length > 0 && { missingResponses }),
    };
}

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

    // Only a repo has models and requests: `unreadable` is null for a folder that is none.
    const ofRepo = await repoFindings(folder, unreadable !== null);

    signal.throwIfAborted();

    const found = { files, unreadable: unreadable ?? [], ...ofRepo };

    return { reportVersion: 1, valid: isValid(found, strict), ...found };
}
