import { mkdir, open } from 'node:fs/promises';
import { join } from 'node:path';

import { assertDocName } from '@mandor/schema';

import { NameTakenError } from '../collection/name-taken-error.js';
import { fileExists } from '../disk/file-exists.js';
import { writeRefusal } from '../disk/write-refusal.js';
import { docTextWith } from './doc-text-with.js';
import { appendToLevel } from './doc-order.js';
import { docFile, docFolderDir, docsDir } from './doc-path.js';

/** What the caller chose before the doc existed: its file, its title and the folder it goes in. */
type NewDoc = { name: string; title: string; folder?: string | undefined };

/**
 * Makes one doc with its title and nothing else. The body is born empty because the editor is
 * what fills it: a new note that arrived with a heading already written would be a heading
 * nobody chose, and deleting it is the first thing its author would have to do.
 *
 * It opens the file instead of writing it through the atomic path, and the two reasons are one:
 * a creation that has to fail when the name is taken cannot arrive by a rename over whatever is
 * there, and a file born with a single short block has no text a crash could truncate.
 *
 * The exclusive flag is what refuses, not a look before the write: between a look and a write
 * another window can create the same name, and the answer to that has to be the same refusal.
 * The look before it is for the same name in another folder, where the flag does not reach.
 */
export async function createDoc(root: string, workspaceId: string, doc: NewDoc): Promise<void> {
    const { name, title, folder = '' } = doc;

    assertDocName(name);

    const path = join(docFolderDir(root, workspaceId, folder), name);

    if (await fileExists(docFile(root, workspaceId, name))) {
        throw new NameTakenError(name);
    }

    await mkdir(docsDir(root, workspaceId), { recursive: true });

    try {
        const handle = await open(path, 'wx');

        try {
            await handle.write(docTextWith('', { title }));
        } finally {
            await handle.close();
        }
    } catch (error) {
        throw writeRefusal(error, name);
    }

    await appendToLevel({ root, workspaceId, folder }, name);
}
