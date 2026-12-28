/** A control whose list is open: the list says what it is, and the text would lie over it. */
const OPENED = '[aria-haspopup][aria-expanded="true"]';

/** The line of text a control holds inside its own box, where the box is not what cuts it. */
const INNER_LINE = '[data-part="editable"], [data-fade-overflow]';

function cutsItsText(control: HTMLElement): boolean {
    const line = control.querySelector<HTMLElement>(INNER_LINE) ?? control;

    return line.scrollWidth > line.clientWidth;
}

/**
 * Whether the text of a tooltip says something its control does not say already. One that repeats
 * what the control reads, `whenCut`, does so only while the control cuts it.
 */
export function addsToControl(control: HTMLElement, whenCut: boolean): boolean {
    return !control.matches(OPENED) && (!whenCut || cutsItsText(control));
}
