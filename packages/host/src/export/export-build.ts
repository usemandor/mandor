import { GIVEN_EXAMPLE_NAMES } from '@mandor/i18n/given-names';
import { selectWorkspaceData, type InteropCodec, type InteropFormat } from '@mandor/interop-core';
import { exportWriteRequestSchema } from '@mandor/ipc';
import { FormatError } from '@mandor/schema';
import { exportFolderName } from '@mandor/store-fs';

import { formattedHandler } from '../ipc/formatted-handler.js';
import { documentsIn, type ExportDocument, type Serializing } from './export-documents.js';
import type { ExportReads } from './export-reads.js';
import { valuesWritten } from './export-values.js';

export type ExportBuildDeps = {
    /** The formats the app writes. The request names one by its id. */
    formats: readonly InteropFormat[];
    /** Every secret value this machine keeps, whether a send used it today or not. */
    keptSecrets: () => Promise<readonly string[]>;
    reads: ExportReads;
};

/** What a write has built, still as data: at least one document, and the name they go by. */
export type Built = Pick<Serializing, 'kept'> & {
    /** How the format turns a document into text. */
    codec: InteropCodec;
    format: InteropFormat;
    name: string;
    documents: ExportDocument[];
    /** The path of the file, when the export is a single one. */
    file: string | null;
};

/**
 * The workspace cut to the leaves that were chosen, as the documents of the format. Nothing is
 * turned into text here: that happens document by document, while writing. The codec loads when
 * an export asks for it, never at startup, and never inside the renderer.
 */
export function documentBuilder({ formats, keptSecrets, reads }: ExportBuildDeps) {
    return formattedHandler(
        exportWriteRequestSchema,
        formats,
        async (root, format, request): Promise<Built> => {
            const { chosen, collection, scope, variables, workspaceId } = request;

            if (format.writes.length === 0) {
                throw new FormatError([`${format.id} writes no file`]);
            }

            const codec = await format.load();
            const data = await reads.shown({ root, workspaceId, collection });
            const cut = selectWorkspaceData(data, new Set(chosen), scope, format.beside);
            const written =
                variables === undefined
                    ? cut
                    : await valuesWritten({ root, workspaceId, data }, cut);
            const files = codec.documentsOf({
                ...written,
                givenExampleNames: GIVEN_EXAMPLE_NAMES,
            });
            const [first, ...rest] = files;

            if (first === undefined) {
                throw new FormatError([`${format.id} wrote nothing`]);
            }

            return {
                name: exportFolderName(cut.name, format.label),
                documents: documentsIn(files),
                file: rest.length === 0 ? first.path : null,
                codec,
                format,
                kept: await keptSecrets(),
            };
        },
    );
}
