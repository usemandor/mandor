/** The ref of the active option of a list: it comes into sight each time another takes the mark. */
export function revealOption(element: HTMLElement | null): void {
    element?.scrollIntoView({ block: 'nearest' });
}
