import { textOfPath, type InteropFormat } from '@mandor/interop-core';
import { CHANNELS, failure, success, type ExportedFile, type Result } from '@mandor/ipc';
import { landExport, type ExportPlace } from '@mandor/store-fs';

import { failureOf } from '../ipc/failure-of.js';
import { pushToWindow, type PushTarget } from '../ipc/push-to-window.js';
import { trackWrite } from '../runtime/write-drain.js';
import type { ChooseSaveFolder } from './choose-save-folder.js';
import { documentBuilder, type Built, type ExportBuildDeps } from './export-build.js';
import { redactedTexts } from './export-documents.js';
import { tellProgress } from './export-progress.js';
import { writeFailure } from './write-failure.js';

export type ExportWriterDeps = ExportBuildDeps & {
    /** Where one file goes: the save dialog of the system, for the files of its format. */
    chooseSavePath: (suggestedName: string, format: InteropFormat) => Promise<string | null>;
    /** Where several go: a folder of the user's choosing, to make the export's own inside it. */
    chooseSaveFolder: ChooseSaveFolder;
    /** Where the progress of a write is told. */
    target: PushTarget;
};

export type ExportWriter = {
    write: (raw: unknown) => Promise<Result<ExportedFile>>;
    /** Writes again the last export of several documents that failed, where it was going. */
    retry: () => Promise<Result<ExportedFile>>;
    /** Cuts the export under way, which then leaves nothing behind, and forgets a failed one. */
    stop: () => void;
};

/** An export that failed with its place already chosen. */
type Failed = { built: Built; place: ExportPlace };

/** One export at a time, from the request to its last file. */
export function createExportWriter(deps: ExportWriterDeps): ExportWriter {
    const build = documentBuilder(deps);
    let running: AbortController | null = null;
    let failed: Failed | null = null;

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

        return landKept({ built: built.value, place }, signal);
    }

    /**
     * Only an export of several documents is kept to write again: the card that shows it is the
     * one that offers to. A single one is asked for again from its dialog, which is still open.
     */
    async function landKept(wanted: Failed, signal: AbortSignal): Promise<Result<ExportedFile>> {
        const landed = await land(deps, wanted.built, wanted.place, signal);
        const again = !landed.ok && !signal.aborted && wanted.built.documents.length > 1;

        failed = again ? wanted : null;

        return landed;
    }

    async function alone(
        work: (signal: AbortSignal) => Promise<Result<ExportedFile>>,
    ): Promise<Result<ExportedFile>> {
        if (running !== null) {
            return failure('export-running', 'another export is still running');
        }

        running = new AbortController();

        try {
            return await work(running.signal);
        } finally {
            running = null;
        }
    }

    return {
        write: (raw) =>
            alone((signal) => {
                failed = null;

                return run(raw, signal);
            }),
        retry: () =>
            alone((signal) => {
                const wanted = failed;

                return wanted === null
                    ? Promise.resolve(failure('not-found', 'no failed export is kept'))
                    : landKept(wanted, signal);
            }),
        stop: () => {
            failed = null;
            running?.abort();
        },
    };
}

/**
 * One file asks for a path, under the name it brings; several ask for a folder, and a folder of
 * their own is made inside it. Null is the user closing the dialog.
 */
async function placeOf(
    deps: ExportWriterDeps,
    { name, file, format }: Built,
): Promise<ExportPlace | null> {
    if (file !== null) {
        const path = await deps.chooseSavePath(file, format);

        return path === null ? null : { kind: 'file', path };
    }

    const folder = await deps.chooseSaveFolder();

    return folder === null ? null : { kind: 'folder', folder, name };
}

async function land(
    { target }: ExportWriterDeps,
    built: Built,
    place: ExportPlace,
    signal: AbortSignal,
): Promise<Result<ExportedFile>> {
    const names = built.documents.map((document) => document.name);
    const progress = tellProgress(names, (push) => {
        pushToWindow(target, CHANNELS.exportProgress, push);
    });
    // A `.json` file is written as JSON when the format can be either.
    const textOf = textOfPath(built.codec, 'path' in place ? place.path : null);
    const files = redactedTexts(built.documents, { textOf, kept: built.kept }, progress.mark);

    try {
        // Disposing cuts the export before the exit waits: what it waits for is the removal of
        // what was staged, not the rest of the export.
        return success({ path: await trackWrite(landExport(place, files, signal)) });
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
