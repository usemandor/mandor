/** A scope or an audience with nothing written in it asks for nothing: it is not sent at all. */
export function askedFor(value: string | undefined): string | undefined {
    return value === undefined || value.trim() === '' ? undefined : value;
}
