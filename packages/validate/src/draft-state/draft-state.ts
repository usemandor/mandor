/** What a text offers to an action that reads it: nothing yet, something it cannot use, or what it needs. */
export type DraftState = 'blank' | 'broken' | 'ready';

/** Whether a text says nothing: empty, or only spaces and lines. */
export function isBlankDraft(text: string): boolean {
    return !/\S/.test(text);
}
