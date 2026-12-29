import type { KeyboardEvent } from 'react';

/** The keys that leave the field for the lines. */
const TO_LINES: ReadonlySet<string> = new Set(['ArrowDown', 'Enter']);

/** Leaves the field for the first line that can be chosen. */
function focusFirstLine(field: HTMLElement): void {
    field
        .closest('[role="menu"]')
        ?.querySelector<HTMLElement>('[role="menuitem"]:not([data-disabled])')
        ?.focus();
}

/**
 * The menu would take a letter for the name of one of its lines: what is typed stays in the
 * field. Escape goes on to the menu, which closes.
 */
export function keepTyped(event: KeyboardEvent<HTMLSpanElement>): void {
    if (event.key === 'Escape') {
        return;
    }

    event.stopPropagation();

    if (TO_LINES.has(event.key)) {
        event.preventDefault();
        focusFirstLine(event.currentTarget);
    }
}
