const POINTING = 'data-pointing';

/**
 * Keys that are not going to the keyboard: the ones that only change what another one does, and
 * the one that puts away what is open, pressed by whoever opened it with the pointer too.
 */
const IN_PASSING: ReadonlySet<string> = new Set([
    'Alt',
    'AltGraph',
    'Control',
    'Escape',
    'Meta',
    'Shift',
]);

/** A command runs from wherever the reader is, and leaves them with what they had in hand. */
function isCommand(event: KeyboardEvent): boolean {
    return IN_PASSING.has(event.key) || event.altKey || event.ctrlKey || event.metaKey;
}

/** Whether what the reader has in hand is the pointer. */
export function isPointing(): boolean {
    return document.documentElement.hasAttribute(POINTING);
}

/**
 * Keeps on the page whether the pointer is what is in use: from the press of a pointer to the
 * next key that walks or writes. The browser draws a focus that a script moved whoever asked for
 * the move, so a menu closed with the pointer left its button lit as if the keyboard were on it;
 * `focus.css` and the tooltips read this to leave it at rest. Returns what stops it.
 */
export function markPointing(): () => void {
    const page = document.documentElement;
    const listening = new AbortController();
    const first = { capture: true, signal: listening.signal };

    document.addEventListener(
        'pointerdown',
        () => {
            page.setAttribute(POINTING, '');
        },
        first,
    );
    document.addEventListener(
        'keydown',
        (event) => {
            if (!isCommand(event)) {
                page.removeAttribute(POINTING);
            }
        },
        first,
    );

    return () => {
        listening.abort();
        page.removeAttribute(POINTING);
    };
}
