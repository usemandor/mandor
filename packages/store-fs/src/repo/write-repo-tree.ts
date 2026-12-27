import { mkdir } from 'node:fs/promises';

import { createRepo, type Repo } from '@mandor/schema';

import { atomicWrite } from '../disk/atomic-write.js';
import { documentOf } from '../disk/document-of.js';
import { readTextOrNull } from '../disk/read-text.js';
import { writeDocument } from '../disk/write-document.js';
import {
    mandorDir,
    gitattributesFile,
    gitignoreFile,
    repoFile,
    workspacesDir,
} from './repo-path.js';

/** Secrets and session state live here. Committing them would publish them. */
const IGNORED = '.mandor/';

/** Without this, a file touched on the other platform comes back as a whole-file diff. */
const GITATTRIBUTES = '* text=auto eol=lf\n';

/** Ignores the private folder, keeping whatever a folder that was there already ignores. */
async function ignorePrivate(file: string): Promise<void> {
    const held = (await readTextOrNull(file)) ?? '';

    if (held.split(/\r?\n/u).includes(IGNORED)) {
        return;
    }

    const kept = held === '' || held.endsWith('\n') ? held : `${held}\n`;

    await atomicWrite(file, `${kept}${IGNORED}\n`);
}

/**
 * Lays out an empty repo. Both git files are written now, before the repo can have a commit. A
 * folder that has its own keeps them: the private folder joins what it ignores, and its
 * attributes are left as its owner wrote them.
 */
export async function writeRepoTree(root: string, name: string): Promise<Repo> {
    const repo = createRepo({ name });

    await mkdir(workspacesDir(root), { recursive: true });
    await mkdir(mandorDir(root), { recursive: true });

    await writeDocument(repoFile(root), documentOf(repo), {});
    await ignorePrivate(gitignoreFile(root));

    if ((await readTextOrNull(gitattributesFile(root))) === null) {
        await atomicWrite(gitattributesFile(root), GITATTRIBUTES);
    }

    return repo;
}
