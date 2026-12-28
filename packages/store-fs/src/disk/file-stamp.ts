import { stat } from 'node:fs/promises';

/**
 * How long a file has to stand for its stamp to be trusted. A system notes the time of a write in
 * steps, of two seconds at worst: two writes within one step leave the same times behind.
 */
const SETTLED_AFTER_MS = 3000;

export type FileStamp = {
    /** What the system notes of the file: when it was written and changed, its size and which it is. */
    key: string;
    /** Whether it has stood long enough for its next write to leave another key. */
    isSettled: boolean;
};

/** The stamp of a file, or nothing when the system gives none: whoever asks reads the file. */
export async function fileStampOf(path: string): Promise<FileStamp | undefined> {
    try {
        const found = await stat(path, { bigint: true });
        const last = found.mtimeMs > found.ctimeMs ? found.mtimeMs : found.ctimeMs;

        return {
            key: [found.mtimeNs, found.ctimeNs, found.size, found.ino].join(' '),
            isSettled: Date.now() - Number(last) > SETTLED_AFTER_MS,
        };
    } catch {
        // Gone or unreadable: the read that follows says which.
        return undefined;
    }
}
