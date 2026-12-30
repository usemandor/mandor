import { DOCS_ORDER_FILE, MODELS_ORDER_FILE } from '@mandor/schema';
import {
    COLLECTION_DEFINITION_FILE,
    COLLECTIONS_FILE,
    FOLDER_FILE,
    repoFile,
} from '@mandor/store-fs';

import {
    CONTAINER_KINDS,
    fileNameOf,
    folderOf,
    NAMED_BY_FILE,
    type SubjectKind,
    subjectKindOf,
} from '../history/subject-kind.js';

/** The list that keeps the order of a thing, and the key the thing has in it. */
export type Holder = { file: string; list: 'workspaces' | 'order'; key: string };

/** The file of the level `depth` folders below the root of the collections, docs or models. */
const LEVEL_FILE: Record<string, (depth: number) => string> = {
    collections: (depth) => [COLLECTIONS_FILE, COLLECTION_DEFINITION_FILE][depth] ?? FOLDER_FILE,
    docs: (depth) => (depth === 0 ? DOCS_ORDER_FILE : FOLDER_FILE),
    models: (depth) => (depth === 0 ? MODELS_ORDER_FILE : FOLDER_FILE),
};

/** `workspaces/<id>/<area>` and what follows it. */
const AREA_DEPTH = 3;

function levelFileOf(segments: readonly string[]): string | null {
    const file = LEVEL_FILE[segments[2] ?? '']?.(segments.length - AREA_DEPTH);

    return file === undefined ? null : [...segments, file].join('/');
}

/** An item is listed by its id; a doc, a model and a response by the name of their file. */
function keyOf(kind: SubjectKind, last: string): string {
    if (NAMED_BY_FILE.has(kind)) {
        return last;
    }

    return last.replace(/\.yaml$/u, '');
}

/** Where the order of the thing a file speaks for is kept; null for what keeps none. */
export function holderOf(path: string): Holder | null {
    const kind = subjectKindOf(path);
    const own = CONTAINER_KINDS.has(kind) ? folderOf(path) : path;
    const segments = own.split('/');
    const last = fileNameOf(own);

    if (kind === 'workspace') {
        return { file: repoFile(''), list: 'workspaces', key: last };
    }

    const file = levelFileOf(segments.slice(0, -1));

    // A list of order is kept by no other list: its level file is itself.
    if (file === null || file === path) {
        return null;
    }

    return { file, list: 'order', key: keyOf(kind, last) };
}

/** The files of the workspace, the collection and the folders a file is inside, outermost first. */
export function containersOf(path: string): string[] {
    const segments = path.split('/');
    const containers: string[] = [];

    if (segments[0] !== 'workspaces') {
        return containers;
    }

    containers.push(`${segments.slice(0, 2).join('/')}/workspace.yaml`);

    for (let end = AREA_DEPTH + 1; end < segments.length; end += 1) {
        const level = levelFileOf(segments.slice(0, end));

        if (level !== null) {
            containers.push(level);
        }
    }

    return containers.filter((container) => container !== path);
}
