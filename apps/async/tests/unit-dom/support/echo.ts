/** Reads a sentence as the key it is written under, followed by what it was given to say. */
export function echo(key: string, values: Record<string, number | string> = {}): string {
    return [key, ...Object.values(values)].join(' ');
}
