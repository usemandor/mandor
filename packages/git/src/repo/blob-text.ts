import { runText } from '../git/run.js';

/** The content a tree names by `id`, byte for byte: the last newline of a file is data. */
export function blobText(root: string, id: string): Promise<string> {
    return runText(['cat-file', 'blob', id], root);
}

/** The content of one side of a change, empty where the change had none. */
export async function sideText(root: string, id: string | null): Promise<string> {
    return id === null ? '' : await blobText(root, id);
}
