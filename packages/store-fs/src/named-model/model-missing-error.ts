import { FileReadError } from '../disk/file-read-error.js';

/** No file holds the model asked for: it was renamed, removed, or never there. */
export class ModelMissingError extends FileReadError {
    constructor(path: string, name: string) {
        super({ path, message: `no model is called ${name}` });
        this.name = 'ModelMissingError';
    }
}
