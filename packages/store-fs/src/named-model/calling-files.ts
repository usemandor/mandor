import { join } from 'node:path';

import { childPath } from '@mandor/schema';
import type { Document } from 'yaml';

import { inGroups } from '../disk/in-groups.js';
import { parsedRead } from '../disk/read-document.js';
import { readTextOrNull } from '../disk/read-text.js';
import { treeFilePaths } from '../tree/tree-entries.js';
import { workspaceDir } from '../workspace/workspace-path.js';
import { callsTo } from './renamed-text.js';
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

/** A file read for its calls; one with no `$ref` written in it is not even parsed. */
async function refFile(root: string, path: string) {
    const file = join(root, path);
    const text = await readTextOrNull(file);

    if (text?.includes('$ref') !== true) {
        return null;
    }

    const read = parsedRead(file, text, (input) => input);

    return read.ok ? { file, text, document: read.document, value: read.value } : null;
}

/** A file nobody can read, or that calls no one, is nobody's caller. */
async function callingFile(root: string, path: string, name: string): Promise<CallingFile[]> {
    const read = await refFile(root, path);

    if (read === null) {
        return [];
    }

    const calls = callsTo(read.document, name);
    const scripts = scriptRefsIn(read.value, name);
    const found = calls.length + scripts.length > 0;

    const { file, text, document } = read;

    return found ? [{ file, path, text, document, calls, scripts }] : [];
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

/** A schema that writes a `$ref`: its file by the path from the repo, where in it and its text. */
export type WrittenSchema = { path: string; at: string; text: string };

/** Every schema of a workspace that writes a `$ref`, whatever it calls. */
export async function writtenRefs(root: string, workspaceId: string): Promise<WrittenSchema[]> {
    const files = await schemaFiles(root, workspaceId);
    const found = await inGroups(files, async (path) => {
        const read = await refFile(root, path);
        const texts = read === null ? [] : schemaTextsOf(read.document);

        return texts.map(({ node, at }) => ({ path, at, text: node.value }));
    });

    return found.flat();
}
