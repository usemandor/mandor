import { settlePendingWrites } from '@mandor/shell';

/** The items whose last write from a sheet main refused. */
const FAILED = new Set<string>();

export function noteFailedWrite(resource: string): void {
    FAILED.add(resource);
}

/**
 * Sends what a sheet still waits to write and answers whether it reached the file, so that a
 * sheet is never left with a change that was lost on the way out.
 */
export async function settleSheetWrite(resource: string): Promise<boolean> {
    FAILED.delete(resource);
    await settlePendingWrites();

    return !FAILED.delete(resource);
}
