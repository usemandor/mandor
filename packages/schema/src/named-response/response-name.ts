import { fitsFileName } from '../id/fits-file-name.js';
import { IdError } from '../id/id-error.js';
import { isModelName } from '../named-model/model-name.js';

/** What tells the file of a shared response from a model in the same folder. */
export const RESPONSE_SUFFIX = '.response.yaml';

export function responseFileName(name: string): string {
    return `${name}${RESPONSE_SUFFIX}`;
}

/** A shared response takes the names a model takes; one of each may share a name. */
export function isResponseName(value: string): boolean {
    return isModelName(value) && fitsFileName(responseFileName(value));
}

/** Throws unless the name is one a shared response can take. */
export function assertResponseName(value: string): void {
    if (!isResponseName(value)) {
        throw new IdError(value);
    }
}

/** The name of the response a file holds, or nothing when the file is no response. */
export function responseNameOfFile(file: string): string | undefined {
    const name = file.slice(0, -RESPONSE_SUFFIX.length);

    return file.endsWith(RESPONSE_SUFFIX) && isResponseName(name) ? name : undefined;
}
