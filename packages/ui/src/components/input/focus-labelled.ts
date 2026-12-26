/** The elements a `<label>` reaches by itself. */
const LABELABLE = 'button, input, meter, output, progress, select, textarea';

/** Hands the focus to a control the browser's own label cannot reach, like an editable line. */
export function focusLabelled(id: string): void {
    const control = document.getElementById(id);

    if (control !== null && !control.matches(LABELABLE)) {
        control.focus();
    }
}
