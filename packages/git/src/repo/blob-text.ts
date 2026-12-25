import { runText } from '../git/run.js';

/** The content a tree names by `id`, byte for byte: the last newline of a file is data. */
export function blobText(root: string, id: string): Promise<string> {
    return runText(['cat-file', 'blob', id], root);
}
