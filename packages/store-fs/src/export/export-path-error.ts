/** A path an export was asked to write that would not stay inside the folder of the export. */
export class ExportPathError extends Error {
    constructor(path: string) {
        super(`the path "${path}" does not stay inside the export`);
        this.name = 'ExportPathError';
    }
}
