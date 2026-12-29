import { itemPartsOf, readItemFile } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { exampleKeys, examplesApart, type RequestExample } from '@mandor/schema';

import { requestOf } from './load-request.js';

/** An example as the file of its request has it now, or why it could not be read. */
export type ExampleOnDisk = { code: ErrorCode | null } | { example: RequestExample | undefined };

export async function exampleOnDisk(item: string, key: string): Promise<ExampleOnDisk> {
    const parts = itemPartsOf(item);

    if (parts === null) {
        return { example: undefined };
    }

    const read = await readItemFile(parts);

    if (read === null) {
        return { code: null };
    }

    if (!read.ok) {
        return { code: read.error.code };
    }

    const disk = requestOf(read.value);

    if (disk === null) {
        return { code: 'fs-read' };
    }

    return { example: examplesApart(disk.examples)[exampleKeys(disk.examples).indexOf(key)] };
}
