const FOCUS_EVENTS = ['blur', 'focus', 'focusin', 'focusout'] as const;

function inMenu(target: EventTarget | null): boolean {
    return (
        target instanceof Element && target.closest('[data-part="context-menu-content"]') !== null
    );
}

function selectionRange(): Range | null {
    const selection = window.getSelection();

    return selection === null || selection.rangeCount === 0
        ? null
        : selection.getRangeAt(0).cloneRange();
}

function restore(range: Range | null, field: Element | null): void {
    // An input keeps its own selection; a line written in the page shares the one of the page.
    if (
        range === null ||
        field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement
    ) {
        return;
    }

    const selection = window.getSelection();

    selection?.removeAllRanges();
    selection?.addRange(range);
}

/**
 * Keeps the field in focus, as far as it can tell, while its menu is open: a field that commits,
 * folds or hides its value on blur is not being left. The focus moving into the menu and back is
 * kept from it, and from the layers above it that close when the focus goes elsewhere. Answers
 * how to give the focus and the selection back.
 */
export function holdFieldFocus(): () => void {
    const field = document.activeElement;
    const range = selectionRange();
    const page = document.documentElement;
    let returning = false;

    function hush(event: Event): void {
        const other = event instanceof FocusEvent ? event.relatedTarget : null;
        const leaving = event.target === field && (returning || inMenu(other));
        const arriving = inMenu(event.target) && other === field;

        if (leaving || arriving) {
            event.stopPropagation();
        }
    }

    // Past the menu itself and before the layers, which listen on the document.
    function keepInMenu(event: Event): void {
        if (inMenu(event.target)) {
            event.stopPropagation();
        }
    }

    FOCUS_EVENTS.forEach((type) => {
        window.addEventListener(type, hush, true);
    });
    page.addEventListener('focusin', keepInMenu);

    return () => {
        returning = true;

        if (field instanceof HTMLElement) {
            field.focus({ preventScroll: true });
        }

        restore(range, field);
        FOCUS_EVENTS.forEach((type) => {
            window.removeEventListener(type, hush, true);
        });
        page.removeEventListener('focusin', keepInMenu);
    };
}
