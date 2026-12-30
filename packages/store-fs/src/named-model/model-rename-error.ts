import type { Stopped } from '../disk/all-or-none.js';

/** The code of a refusal of the system; its message names folders of the machine. */
function codeOf(reason: unknown): string {
    const code = (reason as { code?: unknown } | null | undefined)?.code;

    return typeof code === 'string' ? ` (${code})` : '';
}

function outcome(left: readonly string[]): string {
    return left.length === 0
        ? 'Nothing changed.'
        : `These could not be put back and call it by the new name: ${left.join(', ')}.`;
}

/**
 * A model or a shared response that could not be given another name, by the file that would not be written. The paths
 * are from the origin, and `left` holds the files that could not be put back.
 */
export class ModelRenameError extends Error {
    readonly file: string;
    readonly left: readonly string[];

    constructor({ file, reason, left }: Stopped, what: 'model' | 'response' = 'model') {
        super(
            `The ${what} was not renamed: ${file} could not be written${codeOf(reason)}. ${outcome(left)}`,
        );
        this.name = 'ModelRenameError';
        this.file = file;
        this.left = left;
    }
}
