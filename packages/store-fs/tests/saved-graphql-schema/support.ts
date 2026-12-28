import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { createWorkspace, writeRepoTree } from '../../src/index.js';
import { savedGraphqlSchemaFiles } from '../../src/saved-graphql-schema/saved-graphql-schema-path.js';

/** An SDL a careless rewrite would change: a CRLF, a tab, and spaces at the end of a line. */
export const ODD_SDL = ['type Query {\r', '\tping: String  ', '}', ''].join('\n');

/** A repo with one workspace, `tienda`, in a temporary folder. */
export async function repoWithWorkspace(): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'mandor-graphql-schemas-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'tienda', name: 'Tienda', kind: 'sync' });

    return root;
}

export function removeRepo(root: string): Promise<void> {
    return rm(root, { recursive: true, maxRetries: 10, force: true });
}

/** Writes one of the two files of a schema by hand, as a pull or a cut write would leave it. */
export async function writeByHand(
    root: string,
    id: string,
    which: 'yaml' | 'sdl',
    text: string,
): Promise<void> {
    const path = savedGraphqlSchemaFiles(root, 'tienda', id)[which];

    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
}

/** The bytes of one of the two files of a schema, as text. */
export async function fileText(root: string, id: string, which: 'yaml' | 'sdl'): Promise<string> {
    return readFile(savedGraphqlSchemaFiles(root, 'tienda', id)[which], 'utf8');
}
