import { compileSchema } from '../compile-schema/compile-schema.js';
import { isBlankDraft, type DraftState } from './draft-state.js';

/**
 * What the text of a schema offers to a generation. A text read before the checker has loaded
 * counts as ready: there is no verdict against it yet, and whoever asked reads again when the
 * checker arrives.
 */
export function schemaState(text: string): DraftState {
    if (isBlankDraft(text)) {
        return 'blank';
    }

    const compiled = compileSchema(text);

    if (compiled.ok || 'waiting' in compiled) {
        return 'ready';
    }

    return 'broken';
}
