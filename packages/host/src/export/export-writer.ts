import { CHANNELS, failure, success, type ExportedFile, type Result } from '@mandor/ipc';
import { landExport, type ExportPlace } from '@mandor/store-fs';

import { failureOf } from '../ipc/failure-of.js';
import { pushToWindow, type PushTarget } from '../ipc/push-to-window.js';
import { trackWrite } from '../runtime/write-drain.js';
import type { ChooseSaveFolder } from './choose-save-folder.js';
import type { ChooseSavePath } from './choose-save-path.js';
import { documentBuilder, type Built, type ExportBuildDeps } from './export-build.js';
import { redactedTexts } from './export-documents.js';
import { tellProgress } from './export-progress.js';
import { writeFailure } from './write-failure.js';

export type ExportWriterDeps = ExportBuildDeps & {
    /** Where one file goes: the save dialog of the system. */
    chooseSavePath: ChooseSavePath;
    /** Where several go: a folder of the user's choosing, to make the export's own inside it. */
    chooseSaveFolder: ChooseSaveFolder;
    /** Where the progress of a write is told. */
    target: PushTarget;
};

export type ExportWriter = {
    write: (raw: unknown) => Promise<Result<ExportedFile>>;
    /** Cuts the export under way, which then leaves nothing behind. */
    stop: () => void;
};

/** One export at a time, from the request to its last file. */
export function createExportWriter(deps: ExportWriterDeps): ExportWriter {
    const build = documentBuilder(deps);
    let running: AbortController | null = null;

    async function run(raw: unknown, signal: AbortSignal): Promise<Result<ExportedFile>> {
        const built = await build(raw);

        if (!built.ok) {
            return built;
        }

        // Nothing is asked of a person whose export was already cut.
        const place = signal.aborted ? null : await placeOf(deps, built.value);

        if (place === null || signal.aborted) {
            return success({ path: null });
        }

        return land(deps, built.value, place, signal);
    }

    async function write(raw: unknown): Promise<Result<ExportedFile>> {
        if (running !== null) {
            return failure('export-running', 'another export is still running');
        }

        running = new AbortController();

        try {
            return await run(raw, running.signal);
        } finally {
            running = null;
        }
    }

    return { write, stop: () => running?.abort() };
}

/**
 * One file asks for a path, under the name it brings; several ask for a folder, and a folder of
 * their own is made inside it. Null is the user closing the dialog.
 */
async function placeOf(deps: ExportWriterDeps, { name, file }: Built): Promise<ExportPlace | null> {
    if (file !== null) {
        const path = await deps.chooseSavePath(file);

        return path === null ? null : { kind: 'file', path };
    }

    const folder = await deps.chooseSaveFolder();

    return folder === null ? null : { kind: 'folder', folder, name };
}

async function land(
    { target, reads }: ExportWriterDeps,
    built: Built,
    place: ExportPlace,
    signal: AbortSignal,
): Promise<Result<ExportedFile>> {
    const names = built.documents.map((document) => document.name);
    const progress = tellProgress(names, (push) => {
        pushToWindow(target, CHANNELS.exportProgress, push);
    });
    const files = redactedTexts(built.documents, built, progress.mark);

    try {
        // Disposing cuts the export before the exit waits: what it waits for is the removal of
        // what was staged, not the rest of the export.
        const path = await trackWrite(landExport(place, files, signal));

        reads.release();

        return success({ path });
    } catch (error) {
        return signal.aborted ? success({ path: null }) : failureOfLanding(error);
    } finally {
        progress.close();
    }
}

/** A fault of the disk carries its paths in the message; one of a document does not. */
function failureOfLanding(error: unknown): ReturnType<typeof failure> {
    const ofDisk = error instanceof Error && 'syscall' in error;

    return ofDisk ? writeFailure(error) : failureOf(error);
}
