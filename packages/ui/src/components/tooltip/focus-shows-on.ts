import { isPointing } from '../../lib/mark-pointing.js';

/**
 * Whether the window draws the focus that landed on a control. One that a pointer left behind,
 * or that a menu gives back while the pointer is in use, is drawn nowhere: nobody walked to that
 * control to ask what it does.
 */
export function focusShowsOn(control: HTMLElement): boolean {
    return !isPointing() && !control.matches(':focus:not(:focus-visible)');
}
