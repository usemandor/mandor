import type { RequestLine } from '@mandor/schema';

/** Names and values of the rows that travel, in the order they are written. */
export function sentLinesOf(
    lines: readonly RequestLine[] | undefined,
    resolve: (text: string) => string,
): [string, string][] {
    return (lines ?? [])
        .filter((line) => line.enabled && line.key !== '')
        .map((line) => [resolve(line.key), resolve(line.value)]);
}
