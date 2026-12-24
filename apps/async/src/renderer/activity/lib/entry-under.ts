/** The entry of the row an event happened over, if it happened over one. */
export function entryUnder(target: EventTarget): string | null {
    return target instanceof Element
        ? (target.closest('[data-entry]')?.getAttribute('data-entry') ?? null)
        : null;
}
