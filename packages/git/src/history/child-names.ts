import { posix } from 'node:path';

import { modelNameOfFile, responseNameOfFile } from '@mandor/schema';
import { entityOfPath, nameInText } from '@mandor/store-fs';

import { runText } from '../git/run.js';

/** The lines read under a name, for one written over several. */
const UNDER = 4;

/** The files that hold a child of a folder: its items, its notes and the files of its folders. */
const CHILD_FILES = ['*.yaml', '*.md', '*/collection.yaml', '*/folder.yaml'].map(
    (name) => `:(glob)${name}`,
);

/** What the order of a folder calls the child a file is about: a folder, an item or a note. */
function childOf(inside: string): string {
    const [first = '', below] = inside.split('/');

    return below === undefined ? first.replace(/\.yaml$/, '') : first;
}

/** The line of the name of a file and those indented under it. */
function valueOf(lines: readonly string[], key: string): string | undefined {
    const at = lines.findIndex((line) => line.startsWith(key));

    if (at === -1) {
        return undefined;
    }

    const next = lines.findIndex((line, index) => index > at && !line.startsWith(' '));

    return lines.slice(at, next === -1 ? lines.length : next).join('\n');
}

/** A note says its name in the block it opens with, anything else in its yaml. */
function nameOf(path: string, lines: readonly string[]): string {
    const note = path.endsWith('.md');
    const value = valueOf(lines, note ? 'title:' : 'name:');

    if (value === undefined) {
        return '';
    }

    return nameInText(path, note ? `---\n${value}\n---\n` : value);
}

/** The lines git found, by the file that holds them. */
function linesByPath(found: string, tree: string): Map<string, string[]> {
    const files = new Map<string, string[]>();

    for (const entry of found.split('\n')) {
        const [place = '', line] = entry.split('\0');

        // Between two runs of lines of one file git writes a mark that belongs to none.
        if (line === undefined) {
            continue;
        }

        const path = place.slice(tree.length + 1);
        const lines = files.get(path) ?? [];

        lines.push(line);
        files.set(path, lines);
    }

    return files;
}

/** A level of models orders its models and responses by file names, which no text carries. */
async function modelNames(
    root: string,
    orderPath: string,
    tree: string,
): Promise<[string, string][]> {
    if (entityOfPath(orderPath)?.area !== 'model') {
        return [];
    }

    const found = await runText(['ls-tree', '-z', '--name-only', tree], root).catch(() => '');

    return found.split('\0').flatMap((file): [string, string][] => {
        const name = modelNameOfFile(file) ?? responseNameOfFile(file);

        return name === undefined ? [] : [[file, name]];
    });
}

/**
 * The name of each child a folder orders, by what its order calls it, as `rev` holds them. One
 * call of git reads them all. A child that says no name is not in the answer, and a revision the
 * history does not have answers with none.
 */
export async function childNames(
    root: string,
    rev: string,
    orderPath: string,
): Promise<Map<string, string>> {
    const folder = posix.dirname(orderPath);
    // The folder is part of the tree asked, so the patterns name its children alone.
    const tree = `${rev}:${folder}`;
    const wanted = ['-e', '^name:', '-e', '^title:'];
    const found = await runText(
        ['grep', '-z', '-a', '--no-color', `-A${String(UNDER)}`, ...wanted, tree, '--'].concat(
            CHILD_FILES,
        ),
        root,
    ).catch(() => '');
    const names = new Map<string, string>();

    for (const [path, lines] of linesByPath(found, tree)) {
        // What a file is, and so where its name is, is read from its whole path.
        const name = nameOf(`${folder}/${path}`, lines);

        if (name !== '') {
            names.set(childOf(path), name);
        }
    }

    return new Map([...names, ...(await modelNames(root, orderPath, tree))]);
}
