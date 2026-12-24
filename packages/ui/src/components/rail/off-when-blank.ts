import { isBlankDraft } from '@mandor/validate';

/** Why an action over a text is off: the reason while the text says nothing, none otherwise. */
export function offWhenBlank(text: string, reason: string | undefined): string | undefined {
    return isBlankDraft(text) ? reason : undefined;
}
