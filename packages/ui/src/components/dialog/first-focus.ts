/**
 * Starts the focus of a dialog on the control that carries `data-first-focus`; with none, it goes
 * to the first of all. React's `autoFocus` would run before the dialog holds the focus in, and
 * what stands behind it could still take it.
 */
export function startOnFirstFocus(event: Event): void {
    const sheet = event.currentTarget;
    const first = sheet instanceof Element ? sheet.querySelector('[data-first-focus]') : null;

    if (first instanceof HTMLElement) {
        event.preventDefault();
        first.focus();
    }
}
