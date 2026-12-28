import { join } from 'node:path';

import { childPath } from '@mandor/schema';
import { namedRefsIn } from '@mandor/validate';
import type { Document } from 'yaml';

import { inGroups } from '../disk/in-groups.js';
import { parsedRead } from '../disk/read-document.js';
import { readTextOrNull } from '../disk/read-text.js';
import { treeFilePaths } from '../tree/tree-entries.js';
import { workspaceDir } from '../workspace/workspace-path.js';
import { type SchemaText, schemaTextsOf } from './schema-texts.js';
import { scriptRefsIn } from './script-refs.js';

/** What of a workspace writes a schema down. */
const HOLDING_FOLDERS = ['collections', 'connections', 'models'];

/**
 * A file that calls a model, with its schemas that do and the places of its scripts that write a
 * call to it. `path` is relative to the repo.
 */
export type CallingFile = {
    file: string;
    path: string;
    text: string;
    document: Document;
    calls: SchemaText[];
    scripts: string[];
};

function isYaml(fileName: string): boolean {
    return fileName.endsWith('.yaml');
}

/** The yaml files that may hold a schema, by their path from the repo, in one stable order. */
async function schemaFiles(root: string, workspaceId: string): Promise<string[]> {
    const top = workspaceDir(root, workspaceId);
    const found = await Promise.all(
        HOLDING_FOLDERS.map(async (folder) => {
            const below = await treeFilePaths(join(top, folder), isYaml);

            return below.map((path) => `workspaces/${workspaceId}/${childPath(folder, path)}`);
        }),
    );

    return found.flat().sort();
}

/** A file nobody can read, or that calls no one, is nobody's caller. */
async function callingFile(root: string, path: string, name: string): Promise<CallingFile[]> {
    const file = join(root, path);
    const text = await readTextOrNull(file);

    // A file with no `$ref` written in it is not even parsed.
    if (text?.includes('$ref') !== true) {
        return [];
    }

    const read = parsedRead(file, text, (input) => input);

    if (!read.ok) {
        return [];
    }

    const calls = schemaTextsOf(read.document).filter(({ node }) =>
        namedRefsIn(node.value).includes(name),
    );
    const scripts = scriptRefsIn(read.value, name);
    const found = calls.length + scripts.length > 0;

    return found ? [{ file, path, text, document: read.document, calls, scripts }] : [];
}

/** Every file of a workspace with a schema or a script that calls a model. */
export async function callingFiles(
    root: string,
    workspaceId: string,
    name: string,
): Promise<CallingFile[]> {
    const files = await schemaFiles(root, workspaceId);
    const found = await inGroups(files, (path) => callingFile(root, path, name));

    return found.flat();
}
