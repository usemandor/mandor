import { mergeFile, type FileInput } from '../file/merge-file.js';
import { unitsOf } from './clash-units.js';
import { textWith, type Picks } from './text-with.js';

/** The text a file has with these sides picked, `null` when they leave nothing of it. */
export function clashText(input: FileInput, picks: Picks): string | null {
    return textWith(input, unitsOf(mergeFile(input).conflicts), picks);
}
