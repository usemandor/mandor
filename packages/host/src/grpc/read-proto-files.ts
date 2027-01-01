import type { Dirent } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';

import type { GrpcProtoFile } from '@mandor/schema';

import { ProtoFilesRefusedError } from './proto-files-refused-error.js';

const PROTO = /\.proto$/iu;

/** What one definition may hold, in files: a folder picked by mistake is refused, not read whole. */
const MAX_FILES = 2000;

const IMPORT = /^\s*import\s+(?:public\s+|weak\s+)?"([^"]+)"\s*;/gmu;

/**
 * A `.proto`, or a folder that may hold one. Hidden entries and installed packages are not what
 * the person wrote.
 */
function isWanted(entry: Dirent): boolean {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') {
        return false;
    }

    return entry.isDirectory() || (entry.isFile() && PROTO.test(entry.name));
}

/** The `.proto` files under a folder, without following links. */
async function protosUnder(folder: string): Promise<string[]> {
    const found: string[] = [];
    const pending = [folder];

    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
        const entries = await readdir(next, { withFileTypes: true });

        for (const entry of entries.filter(isWanted)) {
            const kept = entry.isDirectory() ? pending : found;

            kept.push(join(next, entry.name));
        }

        refuseTooMany(found);
    }

    return found.sort();
}

function refuseTooMany(paths: readonly string[]): void {
    if (paths.length > MAX_FILES) {
        throw new ProtoFilesRefusedError('grpc-definition-too-large', 'too many .proto files');
    }
}

async function chosenFiles(paths: readonly string[], from: 'files' | 'folder'): Promise<string[]> {
    if (from === 'files') {
        return paths.filter((path) => PROTO.test(path));
    }

    const [folder] = paths;

    return folder === undefined ? [] : protosUnder(folder);
}

/** The texts of the files, refused by their size before any of them is read. */
async function textsOf(paths: readonly string[], limit: number): Promise<string[]> {
    const sizes = await Promise.all(paths.map(async (path) => (await stat(path)).size));
    const total = sizes.reduce((sum, size) => sum + size, 0);

    if (total > limit) {
        throw new ProtoFilesRefusedError(
            'grpc-definition-too-large',
            `the .proto files weigh ${String(total)} bytes, over ${String(limit)}`,
        );
    }

    return Promise.all(paths.map((path) => readFile(path, 'utf8')));
}

function importsIn(texts: readonly string[]): string[] {
    return texts.flatMap((text) => [...text.matchAll(IMPORT)].map((match) => match[1] ?? ''));
}

/**
 * What a file is called inside its definition: the longest tail of its place that an import
 * writes, or its own name. Nothing else of where it was on this machine is kept.
 */
function nameInside(path: string, imports: readonly string[]): string {
    const slashed = path.replaceAll('\\', '/');
    const written = imports.filter((name) => slashed.endsWith(`/${name}`));
    const longest = written.sort((a, b) => b.length - a.length)[0];

    return longest ?? basename(path);
}

/** In a folder, a file is named by where it sits under it, unless an import says otherwise. */
function nameOf(path: string, folder: string | undefined, imports: readonly string[]): string {
    const named = nameInside(path, imports);

    if (folder === undefined) {
        return named;
    }

    const under = path.slice(folder.length).replaceAll('\\', '/').replace(/^\/+/u, '');

    return under.endsWith(named) ? under : named;
}

/**
 * The `.proto` files the person chose, or those of the folder they chose, as a definition keeps
 * them: each under a relative name its imports can find.
 */
export async function readProtoFiles(
    chosen: readonly string[],
    from: 'files' | 'folder',
    limit: number,
): Promise<GrpcProtoFile[]> {
    const paths = await chosenFiles(chosen, from);

    if (paths.length === 0) {
        throw new ProtoFilesRefusedError('grpc-no-proto', 'nothing chosen is a .proto file');
    }

    refuseTooMany(paths);

    const texts = await textsOf(paths, limit);
    const imports = importsIn(texts);
    const folder = { files: undefined, folder: chosen[0] }[from];

    return paths.map((path, index) => ({
        path: nameOf(path, folder, imports),
        text: texts[index] ?? '',
    }));
}
