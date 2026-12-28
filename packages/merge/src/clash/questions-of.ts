import { mergeFile, type FileInput } from '../file/merge-file.js';
import { unitsOf } from './clash-units.js';

/** What a file in conflict asks, without reading it for a person: enough to count it. */
export function questionsOf(input: FileInput): { id: string; asks: string }[] {
    return unitsOf(mergeFile(input).conflicts).map(({ id, asks }) => ({ id, asks }));
}
