import { posix } from 'node:path';

import { parseDocument } from 'yaml';

/** The files that define a group of the tree: the collection at the top, a folder below. */
const DEFINITIONS = new Set(['collection.yaml', 'folder.yaml']);

/** The files that belong to the workspace as a whole and carry no id of their own. */
const WHOLE = new Set(['workspace.yaml', 'collections.yaml', 'docs.yaml']);

/** The block a doc opens with: `---`, its YAML, `---`. */
const FRONT_MATTER = /^---\r?\n(?:([\s\S]*?)\r?\n)?---(?:\r?\n|$)/u;

/**
 * What an import writes anew each time, and what it writes in its place: the document an item
 * came from, and the hash of what was written, which covers the ids the copy minted for what the
 * item refers to. The content itself is compared whole.
 */
const WRITTEN_ANEW = new Map([
    ['sourceId', '<source>'],
    ['fingerprint', '<fingerprint>'],
]);

/** What a YAML text holds, or `undefined` for a text that is not YAML: it goes by its own id. */
function yamlOf(text) {
    const document = parseDocument(text);

    return document.errors.length > 0 ? undefined : document.toJS();
}

function nameKeyOf(text) {
    const value = yamlOf(text);
    const name = value !== null && typeof value === 'object' ? value['name'] : undefined;

    return typeof name === 'string' && name !== '' ? name : '';
}

function titleOf(text) {
    const front = FRONT_MATTER.exec(text);
    const value = front === null ? undefined : yamlOf(front[1] ?? '');
    const title = value !== null && typeof value === 'object' ? value['title'] : undefined;

    return typeof title === 'string' && title !== '' ? title : '';
}

/** The visible name of a file: a document by its title, anything else by its `name`. */
function visibleNameOf(path, files) {
    const text = files[path] ?? '';
    const extension = posix.extname(path);
    const stem = posix.basename(path, extension);

    if (extension === '.md') {
        return titleOf(text) || stem;
    }

    if (extension === '.graphql') {
        return nameKeyOf(files[`${posix.dirname(path)}/${stem}.yaml`] ?? '') || stem;
    }

    return nameKeyOf(text) || stem;
}

/** The segment of a directory: the name its definition carries, or the directory itself. */
function directoryLabel(directory, files) {
    for (const definition of DEFINITIONS) {
        const text = files[`${directory}/${definition}`];

        if (text !== undefined) {
            return nameKeyOf(text) || posix.basename(directory);
        }
    }

    return posix.basename(directory);
}

function fileLabel(path, files) {
    const base = posix.basename(path);

    if (DEFINITIONS.has(base) || WHOLE.has(base)) {
        return base;
    }

    return `${visibleNameOf(path, files)}${posix.extname(path)}`;
}

/** The path of a file with every id replaced by the visible name of what it names. */
function labelPathOf(path, files) {
    const segments = path.split('/');

    return segments
        .map((segment, index) => {
            const upto = segments.slice(0, index + 1).join('/');

            return index === segments.length - 1
                ? fileLabel(path, files)
                : directoryLabel(upto, files);
        })
        .join('/');
}

/** The id a file or directory is named by, or `''` when it names none. */
function idOfPath(path) {
    const base = posix.basename(path);

    if (WHOLE.has(base)) {
        return '';
    }

    if (DEFINITIONS.has(base)) {
        return posix.basename(posix.dirname(path));
    }

    return posix.basename(path, posix.extname(path));
}

/** Every id the tree is named by, each with the visible path it stands for. */
function idLabels(files) {
    const labels = new Map();

    for (const path of Object.keys(files)) {
        const id = idOfPath(path);

        if (id === '') {
            continue;
        }

        const label = labelPathOf(path, files).replace(/\.[^./]+$/u, '');
        const known = labels.get(id);

        if (known === undefined) {
            labels.set(id, DEFINITIONS.has(posix.basename(path)) ? posix.dirname(label) : label);
        }
    }

    return labels;
}

/** The value with what changes on every import scrubbed out. */
function scrubbed(value) {
    if (Array.isArray(value)) {
        return value.map(scrubbed);
    }

    if (value !== null && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value).map(([key, inner]) => [
                key,
                WRITTEN_ANEW.get(key) ?? scrubbed(inner),
            ]),
        );
    }

    return value;
}

/**
 * The workspace file says who the workspace is: its id, which is new each time, and its name,
 * which an import gives a number when the name is taken. Both are the one place two copies differ.
 */
function withoutOwnIdentity(path, value) {
    return path === 'workspace.yaml' && value !== null && typeof value === 'object'
        ? { ...value, id: '<workspace>', name: '<workspace>' }
        : value;
}

function textOfFile(path, text) {
    if (!path.endsWith('.yaml')) {
        return text;
    }

    const value = yamlOf(text);

    return value === undefined
        ? text
        : JSON.stringify(scrubbed(withoutOwnIdentity(path, value)), null, 2);
}

/** An id is a whole word: `tienda` as an id does not hide the one in a url. */
function wordOf(id) {
    const escaped = id.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

    return new RegExp(`(?<![A-Za-z0-9_-])${escaped}(?![A-Za-z0-9_-])`, 'gu');
}

function withLabels(text, labels) {
    let shown = text;

    for (const [id, label] of labels) {
        shown = shown.replace(wordOf(id), () => `<${label}>`);
    }

    return shown;
}

/**
 * A workspace read off the disk as what a person would name it: every path and every reference
 * to another file written with the visible names instead of the ids, and what an import writes
 * anew each time (the document it came from, the name a taken name is given) left out. Two
 * workspaces that hold the same things have the same snapshot, whatever ids each was given.
 * `files` is every file of one workspace by path from the folder of the workspace.
 */
export function snapshotOf(files) {
    const labels = idLabels(files);
    const seen = new Map();

    for (const [id, label] of labels) {
        const other = seen.get(label);

        if (other !== undefined) {
            throw new Error(`two things go by ${label}: ${other} and ${id}`);
        }

        seen.set(label, id);
    }

    return Object.fromEntries(
        Object.entries(files).map(([path, text]) => [
            labelPathOf(path, files),
            withLabels(textOfFile(path, text), labels),
        ]),
    );
}

/** The files of one workspace of a tree, by path from its folder. */
export async function workspaceFiles(tree, directory) {
    const prefix = `${directory}/`;
    const paths = (await tree.list()).filter((path) => path.startsWith(prefix));
    const entries = await Promise.all(
        paths.map(async (path) => [path.slice(prefix.length), await tree.read(path)]),
    );

    return Object.fromEntries(entries);
}
