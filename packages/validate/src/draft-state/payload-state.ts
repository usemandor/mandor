import { isBlankDraft, type DraftState } from './draft-state.js';

/** What a payload offers to a generation: only JSON that reads tells a schema. */
export function payloadState(text: string): DraftState {
    if (isBlankDraft(text)) {
        return 'blank';
    }

    try {
        JSON.parse(text);

        return 'ready';
    } catch {
        return 'broken';
    }
}
