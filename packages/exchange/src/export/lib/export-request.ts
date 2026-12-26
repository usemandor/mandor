import { createDoorbell } from '@mandor/ui';

/** What the line that rang asks to leave: the open workspace, or one collection by its route. */
export type ExportRequest = { scope: 'collection'; collection: string } | { scope: 'workspace' };

/**
 * The doorbell of the exports. A menu closes the moment a line is chosen and takes its lines with
 * it, so the dialog cannot live in the line: the line rings, and the dialog the app keeps mounted
 * opens.
 */
const EXPORT_REQUESTED = createDoorbell<ExportRequest>();

/** Rings the doorbell. */
export function requestExport(request: ExportRequest): void {
    EXPORT_REQUESTED.ring(request);
}

/** Listens for the doorbell and returns its way out. */
export function onExportRequested(handler: (request: ExportRequest) => void): () => void {
    return EXPORT_REQUESTED.listen(handler);
}
