import { WINDOWS_DEVICE } from '../doc/doc-name.js';
import { fitsFileName } from '../id/fits-file-name.js';
import { IdError } from '../id/id-error.js';

/** What tells the file of a model from the files that keep the order of its level. */
export const MODEL_SUFFIX = '.model.yaml';

/** The letters OpenAPI takes for the name of a component, never a leading dot. */
export const MODEL_NAME = /^[\w-][\w.-]*$/;

/** A model is named once in its workspace: by that name a `$ref` calls it and its file is filed. */
export function isModelName(value: string): boolean {
    return (
        MODEL_NAME.test(value) && !WINDOWS_DEVICE.test(value) && fitsFileName(modelFileName(value))
    );
}

/** Throws unless the name is one a model can take. */
export function assertModelName(value: string): void {
    if (!isModelName(value)) {
        throw new IdError(value);
    }
}

export function modelFileName(name: string): string {
    return `${name}${MODEL_SUFFIX}`;
}

/** The name of the model a file holds, or nothing when the file is no model. */
export function modelNameOfFile(file: string): string | undefined {
    const name = file.slice(0, -MODEL_SUFFIX.length);

    return file.endsWith(MODEL_SUFFIX) && isModelName(name) ? name : undefined;
}
