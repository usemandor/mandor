import { nameInText } from '@mandor/store-fs';

import { runText } from '../git/run.js';
import { blobText } from '../repo/blob-text.js';
import { pathParts } from '../repo/path-parts.js';
import { NAMED_BY_FILE, subjectKindOf } from './subject-kind.js';

/** A text of the history, and the file it was, which says where its name is. */
export type NamedFile = { path: string; blob: string };

/** How many docs are read at a time: each one is a process of git. */
const DOCS_AT_ONCE = 8;

/** A long list of texts is shared out among processes of git, none of them with only a few. */
const GREPS_AT_ONCE = 8;
const GREP_LEAST = 100;

const PLAIN_SEARCH = ['-z', '-a', '-G', '--no-color', '--no-line-number', '--no-column'];

/** Keeps the name of one line git found, `<blob>\0<line>`, unless that blob has one already. */
function takeName(
    names: Map<string, string>,
    paths: ReadonlyMap<string, string>,
    line: string,
): void {
    const [blob = '', text = ''] = line.split('\0');
    const path = paths.get(blob);

    if (path !== undefined && !names.has(blob)) {
        names.set(blob, nameInText(path, text));
    }
}

/** The blobs shared out in the calls of git that look through them side by side. */
function grepParts(blobs: readonly string[]): string[][] {
    const size = Math.max(GREP_LEAST, Math.ceil(blobs.length / GREPS_AT_ONCE));
    const shares = Array.from({ length: Math.ceil(blobs.length / size) }, (_, at) =>
        blobs.slice(at * size, (at + 1) * size),
    );

    return shares.flatMap((share) => pathParts(share));
}

/** The first top level `name:` of every yaml text, without reading them one by one. */
async function yamlNames(root: string, files: readonly NamedFile[]): Promise<Map<string, string>> {
    const paths = new Map(files.map((file) => [file.blob, file.path]));
    const names = new Map<string, string>();

    const found = await Promise.all(
        grepParts([...paths.keys()]).map((part) =>
            // What the person set up for their own searches changes nothing here.
            runText(['grep', ...PLAIN_SEARCH, '-e', '^name:', ...part], root),
        ),
    );

    for (const line of found.flatMap((text) => text.split('\n'))) {
        takeName(names, paths, line);
    }

    return names;
}

/** A doc carries its title in a block that can run over several lines: its whole text is read. */
async function docNames(root: string, files: readonly NamedFile[]): Promise<[string, string][]> {
    const names: [string, string][] = [];

    for (let at = 0; at < files.length; at += DOCS_AT_ONCE) {
        const read = files
            .slice(at, at + DOCS_AT_ONCE)
            .map(async (file): Promise<[string, string]> => {
                const text = await blobText(root, file.blob);

                return [file.blob, nameInText(file.path, text)];
            });

        names.push(...(await Promise.all(read)));
    }

    return names;
}

/**
 * What the name of a file is kept under: its blob, or its path for a model or a response, whose
 * name is the one of its file and not of its text, which two of them may share.
 */
export function nameKey(path: string, blob: string): string {
    if (NAMED_BY_FILE.has(subjectKindOf(path))) {
        return path;
    }

    return blob;
}

/** The name of each file, by `nameKey`. One with none, or that is no entity, has none. */
export async function blobNames(
    root: string,
    files: readonly NamedFile[],
): Promise<Map<string, string>> {
    const byFile = files.filter((file) => NAMED_BY_FILE.has(subjectKindOf(file.path)));
    const yaml = files.filter(
        (file) => file.path.endsWith('.yaml') && !NAMED_BY_FILE.has(subjectKindOf(file.path)),
    );
    const docs = files.filter((file) => file.path.endsWith('.md'));
    const names = await yamlNames(root, yaml);

    for (const [blob, name] of await docNames(root, docs)) {
        names.set(blob, name);
    }

    for (const { path } of byFile) {
        names.set(path, nameInText(path, ''));
    }

    return names;
}
