import { ChangedOnDiskError } from '@mandor/store-fs';

/** What an agent is told of a write made from a read that no longer holds. */
function staleRead(id: string, cause?: unknown): Error {
    return new Error(
        `"${id}" is not what you read: it changed since, or it is gone. Read it again for its new hash, and retry.`,
        { cause },
    );
}

/**
 * Runs an edit made from a read. A file saved since —by the app, a person or another agent— is
 * told the way the agent has to act on it: read again, and decide with what is there now.
 */
export async function asRead<T>(id: string, work: () => Promise<T>): Promise<T> {
    try {
        return await work();
    } catch (error) {
        if (error instanceof ChangedOnDiskError) {
            throw staleRead(id, error);
        }

        throw error;
    }
}

/** Refuses an edit of a file that may not be there yet, when its hash is not the one read. */
export function assertStillRead(id: string, { now, read }: { now: string; read: string }): void {
    if (now !== read) {
        throw staleRead(id);
    }
}
