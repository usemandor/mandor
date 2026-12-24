import { draftValue } from '../draft-value/draft-value.js';
import { isBlankDraft, type DraftState } from './draft-state.js';

/** What a payload offers to a generation: one that reads as it is written tells a schema. */
export function payloadState(text: string): DraftState {
    if (isBlankDraft(text)) {
        return 'blank';
    }

    return draftValue(text) === null ? 'broken' : 'ready';
}
