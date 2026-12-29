import {
    workspaceDataInScope,
    missingModelsOf,
    missingResponsesOf,
    workspaceOutline,
    type InteropFormat,
} from '@mandor/interop-core';
import { CHANNELS, exportOutlineRequestSchema, failure, success } from '@mandor/ipc';

import { formattedHandler } from '../ipc/formatted-handler.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { createExportReads, type ExportReads } from './export-reads.js';
import { createExportWriter, type ExportWriterDeps } from './export-writer.js';

export type ExportHandlerDeps = Omit<ExportWriterDeps, 'reads'>;

/**
 * The channels that write outside the app. The outline is what the dialog shows to choose
 * from; the write takes the leaves left marked, builds the documents in main — the parser lives
 * there — asks the user where they go and writes them redacted, one by one, telling how far it
 * is. The answer carries the path, or the folder made for them when there were several, and
 * never the text.
 *
 * What was read is let go of when the dialog that asked for it says so, never by the write:
 * the dialog may still be open. Stopping cuts a write on its way and forgets a failed one;
 * disposing does both and lets go of what was read.
 */
export function registerExportHandlers(ipc: HandlerIpc, deps: ExportHandlerDeps): () => void {
    const reads = createExportReads();
    const outline = outlineHandler(deps.formats, reads);
    const writer = createExportWriter({ ...deps, reads });

    ipc.handle(CHANNELS.exportOutline, (_event, raw) => outline(raw));
    ipc.handle(CHANNELS.exportWrite, (_event, raw) => writer.write(raw));
    ipc.handle(CHANNELS.exportRetry, () => writer.retry());
    ipc.handle(CHANNELS.exportStop, () => {
        writer.stop();

        return Promise.resolve(success({}));
    });
    ipc.handle(CHANNELS.exportRelease, () => {
        reads.release();

        return Promise.resolve(success({}));
    });

    return () => {
        writer.stop();
        reads.release();
        ipc.removeHandler(CHANNELS.exportOutline);
        ipc.removeHandler(CHANNELS.exportWrite);
        ipc.removeHandler(CHANNELS.exportStop);
        ipc.removeHandler(CHANNELS.exportRetry);
        ipc.removeHandler(CHANNELS.exportRelease);
    };
}

/**
 * The workspace, or the collection the scope names, as the tree of what the format would write.
 * Nothing is built or written: the data is read off the disk, kept for the write that follows,
 * and the format only says which kinds it has no place for.
 */
function outlineHandler(formats: readonly InteropFormat[], reads: ExportReads) {
    return formattedHandler(
        exportOutlineRequestSchema,
        formats,
        async (root, format, { collection, scope, workspaceId }) => {
            const data = workspaceDataInScope(
                await reads.of({ root, workspaceId, collection }),
                scope,
                format.beside,
            );

            const nodes = workspaceOutline(data, format.unwritten, format.unkept);
            const missingModels = missingModelsOf(data, format.unkept, nodes);
            const missingResponses = missingResponsesOf(data, nodes);

            return {
                name: data.name,
                nodes,
                ...(missingModels.length === 0 ? {} : { missingModels }),
                ...(missingResponses.length === 0 ? {} : { missingResponses }),
            };
        },
        (error) => failure('fs-read', String(error)),
    );
}
