import { DOCS_ORDER_FILE, MODELS_ORDER_FILE } from '@mandor/schema';
import {
    COLLECTION_DEFINITION_FILE,
    COLLECTIONS_FILE,
    entityOfPath,
    FOLDER_FILE,
    type FileEntity,
} from '@mandor/store-fs';

/** What a file of the repo is to a person; `order` is the bookkeeping no one asked about. */
export type SubjectKind =
    | 'workspace'
    | 'collection'
    | 'folder'
    | 'request'
    | 'connection'
    | 'environment'
    | 'doc'
    | 'docFolder'
    | 'model'
    | 'modelFolder'
    | 'response'
    | 'globals'
    | 'schema'
    | 'definition'
    | 'order'
    | 'file';

const COLLECTION_KINDS = new Map<string, SubjectKind>([
    [COLLECTIONS_FILE, 'order'],
    [COLLECTION_DEFINITION_FILE, 'collection'],
    [FOLDER_FILE, 'folder'],
]);

const DOC_KINDS = new Map<string, SubjectKind>([
    [DOCS_ORDER_FILE, 'order'],
    [FOLDER_FILE, 'docFolder'],
]);

const MODEL_KINDS = new Map<string, SubjectKind>([
    [MODELS_ORDER_FILE, 'order'],
    [FOLDER_FILE, 'modelFolder'],
]);

const KINDS: Record<FileEntity['area'], (name: string) => SubjectKind> = {
    repo: () => 'order',
    globals: () => 'globals',
    workspace: () => 'workspace',
    collections: (name) => COLLECTION_KINDS.get(name) ?? 'request',
    doc: (name) => DOC_KINDS.get(name) ?? 'doc',
    model: (name) => MODEL_KINDS.get(name) ?? 'model',
    response: () => 'response',
    environment: () => 'environment',
    connection: () => 'connection',
    'graphql-schema': () => 'schema',
    'grpc-definition': () => 'definition',
};

/** The name of the file at the end of a path of the repo. */
export function fileNameOf(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1);
}

/** The folder a path of the repo is in; empty at the root. */
export function folderOf(path: string): string {
    return path.slice(0, Math.max(path.lastIndexOf('/'), 0));
}

export function subjectKindOf(path: string): SubjectKind {
    const entity = entityOfPath(path);

    return entity === null ? 'file' : KINDS[entity.area](fileNameOf(path));
}

/** The files an origin keeps about itself: nobody's work, so never listed nor taken back. */
export function isSetupFile(path: string): boolean {
    return (
        entityOfPath(path)?.area === 'repo' || path === '.gitignore' || path === '.gitattributes'
    );
}

/** The kinds whose name is the one of their file, which its text does not carry. */
export const NAMED_BY_FILE: ReadonlySet<SubjectKind> = new Set(['model', 'response']);

/** The kinds whose file speaks for a folder and everything in it. */
export const CONTAINER_KINDS: ReadonlySet<SubjectKind> = new Set([
    'workspace',
    'collection',
    'folder',
    'docFolder',
    'modelFolder',
]);
