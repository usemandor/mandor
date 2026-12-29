import { FileReadError } from '../disk/file-read-error.js';

/** No file holds the one asked for: it was renamed, removed, or never there. */
export class ModelMissingError extends FileReadError {
    constructor(path: string, name: string, what: 'model' | 'response' = 'model') {
        super({ path, message: `no ${what} is called ${name}` });
        this.name = 'ModelMissingError';
    }
}
