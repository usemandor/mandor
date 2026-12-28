import { readFile } from 'node:fs/promises';

import { charsetOf, type ResponseBody } from '@mandor/schema';
import { bodyFile } from '@mandor/store-fs';

/**
 * The most of a stored body that is read back to be judged: what a schema may weigh too. Its text
 * is parsed whole, so past this the memory it costs is not paid.
 */
export const READ_BACK_BYTES = 16 * 1_048_576;

type Stored = Extract<ResponseBody, { kind: 'stored' }>;

/** The text of a stored body, or why there is none to judge. */
export type StoredText = { text: string } | { unread: Unread };

/** Why a stored body gives no text. */
export type Unread = 'too-large' | 'gone' | 'not-text';

/** What a stored body holds, or null when its file cannot be read. */
async function storedBytes(root: string, ref: string): Promise<Buffer | null> {
    try {
        return await readFile(bodyFile(root, ref));
    } catch {
        return null;
    }
}

function textOf(bytes: Uint8Array, type: string): StoredText {
    try {
        return { text: new TextDecoder(charsetOf(type), { fatal: true }).decode(bytes) };
    } catch {
        return { unread: 'not-text' };
    }
}

/**
 * A body that went to disk, read from its file up to `READ_BACK_BYTES` in the charset its type
 * declares, so an answer is judged the same whether it spilled or not.
 */
export async function storedText(root: string, body: Stored): Promise<StoredText> {
    if (body.bytes > READ_BACK_BYTES) {
        return { unread: 'too-large' };
    }

    const bytes = await storedBytes(root, body.ref);

    return bytes === null ? { unread: 'gone' } : textOf(bytes, body.contentType);
}
