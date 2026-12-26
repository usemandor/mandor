/** Lands on the newest row as the panel opens, so the arrows and Delete work at once. */
export function focusFirstRow(list: HTMLUListElement | null): void {
    list?.querySelector('li')?.focus();
}
