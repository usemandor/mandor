import { runText } from '../git/run.js';
import { pathParts } from '../repo/path-parts.js';

/** Keeps the method of each blob git found one in, the first that says it. */
function keep(methods: Map<string, string>, found: string): void {
    for (const line of found.split('\n')) {
        const [blob = '', text = ''] = line.split('\0');
        const method = text.replace('method:', '').replaceAll(/['"]/gu, '').trim();

        if (method !== '' && !methods.has(blob)) {
            methods.set(blob, method);
        }
    }
}

/** The method of every request text asked about, by its blob, all of them in one call of git. */
export async function blobMethods(
    root: string,
    blobs: readonly string[],
): Promise<Map<string, string>> {
    const methods = new Map<string, string>();

    for (const part of pathParts([...new Set(blobs)])) {
        keep(
            methods,
            await runText(['grep', '-z', '-a', '--no-color', '-e', '^method:', ...part], root),
        );
    }

    return methods;
}
