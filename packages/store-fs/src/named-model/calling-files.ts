import { join } from 'node:path';

import { childPath } from '@mandor/schema';
import { namedRefsIn } from '@mandor/validate';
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
 * call to it, or to any of the models asked for. `path` is relative to the repo.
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

/** The yaml files of those folders of a workspace, by their path from the repo, in one order. */
export async function yamlFilesOf(
    root: string,
    workspaceId: string,
    folders: readonly string[],
): Promise<string[]> {
    const top = workspaceDir(root, workspaceId);
    const found = await Promise.all(
        folders.map(async (folder) => {
            const below = await treeFilePaths(join(top, folder), isYaml);

            return below.map((path) => `workspaces/${workspaceId}/${childPath(folder, path)}`);
        }),
    );

    return found.flat().sort();
}

/** A file that writes a `$ref`, as it is read. */
export type Referring = { file: string; text: string; document: Document; value: unknown };

/** A file nobody can read, or with no `$ref` written in it, is nobody's caller. */
export async function referringFile(root: string, path: string): Promise<Referring | undefined> {
    const file = join(root, path);
    const text = await readTextOrNull(file);

    if (text?.includes('$ref') !== true) {
        return undefined;
    }

    const read = parsedRead(file, text, (input) => input);

    return read.ok ? { file, text, document: read.document, value: read.value } : undefined;
}

async function callingFile(
    root: string,
    path: string,
    names: readonly string[],
): Promise<CallingFile[]> {
    const read = await referringFile(root, path);

    if (read === undefined) {
        return [];
    }

    const { file, text, document, value } = read;
    const calls = callsTo(document, names);
    const scripts = [...new Set(names.flatMap((name) => scriptRefsIn(value, name)))];
    const found = calls.length + scripts.length > 0;

    return found ? [{ file, path, text, document, calls, scripts }] : [];
}

/**
 * Every file of a workspace with a schema or a script that calls any of those models, each read
 * once however many are asked.
 */
export async function callingFiles(
    root: string,
    workspaceId: string,
    names: readonly string[],
): Promise<CallingFile[]> {
    const files = await yamlFilesOf(root, workspaceId, HOLDING_FOLDERS);
    const found = await inGroups(files, (path) => callingFile(root, path, names));

    return found.flat();
}

/** A schema that writes a `$ref`: its file by the path from the repo, where in it and its text. */
export type WrittenSchema = { path: string; at: string; text: string };

/** Every schema of a workspace that writes a `$ref`, whatever it calls. */
export async function writtenRefs(root: string, workspaceId: string): Promise<WrittenSchema[]> {
    const files = await yamlFilesOf(root, workspaceId, HOLDING_FOLDERS);
    const found = await inGroups(files, async (path) => {
        const read = await referringFile(root, path);
        const texts = read === undefined ? [] : schemaTextsOf(read.document);

        return texts.map(({ node, at }) => ({ path, at, text: node.value }));
    });

    return found.flat();
}

/** Which of those models a file calls, in a schema or in a script. */
function calledIn({ document, value }: Referring, names: readonly string[]): string[] {
    const written = new Set(schemaTextsOf(document).flatMap(({ node }) => namedRefsIn(node.value)));

    return names.filter((name) => written.has(name) || scriptRefsIn(value, name).length > 0);
}

/** The files that call each of those models, by their path from the repo, each read once. */
export async function callerPaths(
    root: string,
    workspaceId: string,
    names: readonly string[],
): Promise<ReadonlyMap<string, readonly string[]>> {
    const files = await yamlFilesOf(root, workspaceId, HOLDING_FOLDERS);
    const found = await inGroups(files, async (path) => {
        const read = await referringFile(root, path);

        return read === undefined ? [] : calledIn(read, names).map((name) => ({ name, path }));
    });
    const callers = Map.groupBy(found.flat(), ({ name }) => name);

    return new Map([...callers].map(([name, each]) => [name, each.map(({ path }) => path)]));
}
