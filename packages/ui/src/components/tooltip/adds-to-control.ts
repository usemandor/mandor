/** A control whose list is open: the list says what it is, and the text would lie over it. */
const OPENED = '[aria-haspopup][aria-expanded="true"]';

/**
 * Whether the text of a tooltip says something its control does not say already. One that repeats
 * what the control reads, `whenCut`, does so only while the control cuts it.
 */
export function addsToControl(control: HTMLElement, whenCut: boolean): boolean {
    return !control.matches(OPENED) && (!whenCut || control.scrollWidth > control.clientWidth);
}
