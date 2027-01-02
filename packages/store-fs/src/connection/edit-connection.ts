import { type Connection, parseConnection } from '@mandor/schema';

import { atomicWrite } from '../disk/atomic-write.js';
import { contentHashOf } from '../disk/content-hash.js';
import { orRefusal } from '../disk/or-refusal.js';
import { parsedDocument } from '../disk/parsed-document.js';
import type { Hashed } from '../disk/read-hashed.js';
import { unchangedText } from '../disk/unchanged-text.js';
import { type ConnectionPatch, editConnectionDocument } from './connection-text-with.js';
import { connectionFile } from './connection-path.js';

/** An edit made from a read: the hash of the text read, and the fields it changes in it. */
export type ConnectionEdit = {
    expectedHash: string;
    changes: (current: Connection) => ConnectionPatch;
};

/**
 * Applies changes to a connection that must still say what its editor read. A file another
 * process saved since is a refusal and stays as that process left it; a change the domain rejects
 * writes nothing either. Answers the connection written and the hash of its new text.
 */
export async function editConnection(
    root: string,
    workspaceId: string,
    connectionId: string,
    edit: ConnectionEdit,
): Promise<Hashed<Connection>> {
    const file = connectionFile(root, workspaceId, connectionId);
    const text = await unchangedText(file, edit.expectedHash);
    const document = orRefusal(file, () => parsedDocument(text));
    const current = orRefusal(file, () => parseConnection(document.toJS()));
    const edited = editConnectionDocument(document, current, edit.changes(current));

    await atomicWrite(file, edited.text);

    return { value: edited.updated, hash: contentHashOf(edited.text) };
}
