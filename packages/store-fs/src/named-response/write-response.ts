import type { ResponseContent } from '@mandor/schema';

import { writeDocument } from '../disk/write-document.js';
import { readResponseDocument } from './read-response.js';

/** What of a shared response changes; a key that is not there stays as it is. */
export type ResponseChanges = { [Key in keyof ResponseContent]?: ResponseContent[Key] | undefined };

/** An emptied text or list is a key that leaves the file. */
function keysOf(changes: ResponseChanges): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(changes).map(([key, value]) => [
            key,
            value === '' || (Array.isArray(value) && value.length === 0) ? undefined : value,
        ]),
    );
}

/** Writes over a shared response keeping the comments of its file. */
export async function writeResponse(
    root: string,
    workspaceId: string,
    name: string,
    changes: ResponseChanges,
): Promise<void> {
    const { document, file } = await readResponseDocument(root, workspaceId, name);

    await writeDocument(file, document, keysOf(changes));
}
