import { readFile } from 'node:fs/promises';

import { isMissing } from '../disk/is-missing.js';
import { withOpenFileSlot } from '../disk/open-file-slot.js';

/** The marks a tool of Windows leaves at the head of a file it writes in two bytes a letter. */
const ENCODINGS: ReadonlyMap<number, string> = new Map([
    [0xfffe, 'utf-16le'],
    [0xfeff, 'utf-16be'],
]);

/**
 * What a file says, however the program that wrote it encoded it, or `null` when no file is
 * there. Any other failure — a folder in its place, a refused permission — reaches the caller.
 */
export async function readAnyText(path: string): Promise<string | null> {
    try {
        const bytes = await withOpenFileSlot(() => readFile(path));
        const head = bytes.length < 2 ? 0 : bytes.readUInt16BE(0);

        return new TextDecoder(ENCODINGS.get(head) ?? 'utf-8').decode(bytes);
    } catch (error) {
        if (isMissing(error)) {
            return null;
        }

        throw error;
    }
}
