/**
 * Closing a menu gives the focus back to where it was opened from, unless the line chosen already
 * gave it to something else —the field it opened— which keeps it: taking it back would commit that
 * field before anyone typed in it. For the close of every menu surface.
 */
export function keepTakenFocus(event: Event): void {
    const held = document.activeElement;

    // Something took the focus when the menu let it go, rather than nothing holding it.
    if (held !== null && held !== document.body) {
        event.preventDefault();
    }
}
