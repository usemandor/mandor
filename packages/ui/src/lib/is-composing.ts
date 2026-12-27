import type { KeyboardEvent as ReactKeyboardEvent } from 'react';

/**
 * Whether a key belongs to an input method at work: the Enter that takes a word it proposes and
 * the Escape that drops it are still writing, and ask nothing of the field nor of what holds it.
 */
export function isComposing(event: KeyboardEvent | ReactKeyboardEvent): boolean {
    return 'nativeEvent' in event ? event.nativeEvent.isComposing : event.isComposing;
}
