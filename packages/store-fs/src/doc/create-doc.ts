import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { assertDocName } from '@mandor/schema';

import { NameTakenError } from '../collection/name-taken-error.js';
import { writeNewFile } from '../disk/atomic-write.js';
import { fileExists } from '../disk/file-exists.js';
import { writeRefusal } from '../disk/write-refusal.js';
import { docTextWith } from './doc-text-with.js';
import { appendToLevel } from './doc-order.js';
import { docFile, docFolderDir, docsDir } from './doc-path.js';

/**
 * What the caller chose before the doc existed: its file, its title, the folder it goes in and,
 * for one born written, its body.
 */
type NewDoc = {
    name: string;
    title: string;
    folder?: string | undefined;
    body?: string | undefined;
};

/** The title alone, or the body under it; a title asked for wins over one the body opens with. */
function textOf(title: string, body: string | undefined): string {
    const born = docTextWith('', { title });

    return body === undefined ? born : docTextWith(born, { body, title });
}

/**
 * Makes one doc, written once, whole, and only then listed in its level. From the app it is born
 * with its title and nothing else, because the editor is what fills it: a new note that arrived
 * with a heading already written would be a heading nobody chose.
 *
 * It does not go through the atomic path: a creation that has to fail when the name is taken
 * cannot arrive by a rename over whatever is there. The exclusive write is what refuses, not a
 * look before it: between a look and a write another window can create the same name. The look
 * is for the same name in another folder, where the flag does not reach.
 */
export async function createDoc(root: string, workspaceId: string, doc: NewDoc): Promise<void> {
    const { name, title, folder = '', body } = doc;

    assertDocName(name);

    const path = join(docFolderDir(root, workspaceId, folder), name);

    if (await fileExists(docFile(root, workspaceId, name))) {
        throw new NameTakenError(name);
    }

    await mkdir(docsDir(root, workspaceId), { recursive: true });

    try {
        await writeNewFile(path, textOf(title, body), true);
    } catch (error) {
        throw writeRefusal(error, name);
    }

    await appendToLevel({ root, workspaceId, folder }, name);
}
