import type { LoadWarning } from './load-warning.js';
import { parsedRead } from './read-document.js';
import { readFileText } from './read-file-text.js';

/** How many files keep their parsed value: the few a socket resolves against, not every one seen. */
const KEPT = 8;

type Parsed = { text: string; value: unknown };

/** By path, the least recently asked first. */
const parsed = new Map<string, Parsed>();

function keep(path: string, entry: Parsed): void {
    parsed.delete(path);
    parsed.set(path, entry);

    for (const oldest of [...parsed.keys()].slice(0, -KEPT)) {
        parsed.delete(oldest);
    }
}

export type KeptRead<T> = { ok: true; value: T } | { ok: false; warning: LoadWarning };

/**
 * The value of a file that is only looked at, again and again. The text is read every time, so a
 * change from anywhere is seen at once; only its analysis is saved while the text is the same.
 * The value is shared between readers: whoever writes the file reads it apart.
 */
export async function readKept<T>(
    path: string,
    parse: (input: unknown) => T,
): Promise<KeptRead<T>> {
    let text: string;

    try {
        text = await readFileText(path);
    } catch (error) {
        parsed.delete(path);

        return { ok: false, warning: { path, message: String(error) } };
    }

    const held = parsed.get(path);

    if (held?.text === text) {
        keep(path, held);

        return { ok: true, value: held.value as T };
    }

    const read = parsedRead(path, text, parse);

    if (!read.ok) {
        parsed.delete(path);

        return read;
    }

    keep(path, { text, value: read.value });

    return { ok: true, value: read.value };
}
