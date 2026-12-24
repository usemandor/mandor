import { loadedEditorRuntime } from './editor-runtime.js';

/**
 * Offered to what holds the focus before the window takes a step back: whoever keeps a history of
 * its own calls the offer off and takes the step.
 */
export const UNDO_OFFER_EVENT = 'mandor-undo';

/** Whether what holds the focus took the step back for itself. */
function takenByFocus(): boolean {
    const offer = new Event(UNDO_OFFER_EVENT, { cancelable: true });

    return document.activeElement?.dispatchEvent(offer) === false;
}

/**
 * One step of the history over whatever the caret sits in. The editor keeps the history of its
 * document and the browser keeps one per field, so the step goes to the editor when it holds the
 * focus and to the browser otherwise: a window with no editor open still undoes what was typed
 * in its fields. A step back is offered first to the focused element, for a field whose owner
 * wrote its text and can put back what was there.
 */
export function applyEditStep(step: 'redo' | 'undo'): void {
    if (loadedEditorRuntime()?.stepFocusedEditor(step) === true) {
        return;
    }

    if (step === 'undo' && takenByFocus()) {
        return;
    }

    // Deprecated and still the only way to reach the history a field keeps: the accelerator
    // that would have run it belongs to the menu now, so nobody else is going to.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    document.execCommand(step);
}
