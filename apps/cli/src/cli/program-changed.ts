import { statSync } from 'node:fs';

/** Watches the file the program runs from: whether it was written again since this call. */
export function programWatch(path: string): () => boolean {
    function writtenAt(): number | undefined {
        return statSync(path, { throwIfNoEntry: false })?.mtimeMs;
    }

    const started = writtenAt();

    return () => writtenAt() !== started;
}
