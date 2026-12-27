/** A write asked of a folder that is no longer there: a late write does not bring it back. */
export class FolderGoneError extends Error {
    constructor() {
        super('the folder is not there anymore');
        this.name = 'FolderGoneError';
    }
}
