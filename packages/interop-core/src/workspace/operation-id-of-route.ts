/** The words of one segment of a path; a variable of the path reads "by" its name. */
function wordsOf(segment: string): string[] {
    const words = segment
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word !== '')
        .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`);
    const variable = segment.startsWith('{') && !segment.startsWith('{{');

    return variable && words.length > 0 ? ['By', ...words] : words;
}

/**
 * The `operationId` a route spells for the request that carries none: `patchOrdersById`. It
 * comes from the method and the path, so renaming a request breaks no generated client.
 */
export function operationIdOfRoute(method: string, path: string): string {
    return `${method.toLowerCase()}${path.split('/').flatMap(wordsOf).join('')}`;
}
