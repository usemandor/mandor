import { MAX_SEGMENT_LENGTH } from './segment.js';

const BYTES = new TextEncoder();

/** Whether a name is one a file can take: the ceiling is in bytes, not in letters. */
export function fitsFileName(name: string): boolean {
    return BYTES.encode(name).length <= MAX_SEGMENT_LENGTH;
}
