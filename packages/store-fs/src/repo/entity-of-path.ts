import {
    type ChangedEntity,
    DOCS_ORDER_FILE,
    isDocName,
    modelNameOfFile,
    MODELS_ORDER_FILE,
    responseNameOfFile,
    SEGMENT,
} from '@mandor/schema';

import {
    COLLECTION_DEFINITION_FILE,
    COLLECTION_EXTENSION,
    COLLECTIONS_FILE,
    FOLDER_FILE,
} from '../collection/collection-path.js';
import { globalsFile, repoFile, workspacesDir } from './repo-path.js';

/** What a file of a repo can be: the list of origins is no file of one. */
export type FileEntity = Exclude<ChangedEntity, { area: 'origins' }>;

const SEPARATOR = '/';
const WORKSPACE_FILE = 'workspace.yaml';
const YAML = '.yaml';
const SDL_EXTENSION = /\.graphql$/;
/** The files that speak for the directory they sit in: a collection's, and a folder's. */
const DIRECTORY_FILES = [COLLECTION_DEFINITION_FILE, FOLDER_FILE];

/** The folder names, as `repo-path.ts`, `collection-path.ts` and the others spell them. */
const REPO_FILE = repoFile('');
const GLOBALS = globalsFile('');
const WORKSPACES = workspacesDir('');

type EntityIn = (workspaceId: string, tail: string[]) => FileEntity | null;

function isSegment(value: string | undefined): value is string {
    return value !== undefined && SEGMENT.test(value);
}

function idOfYaml(name: string | undefined): string | undefined {
    const id = name?.endsWith(YAML) === true ? name.slice(0, -YAML.length) : undefined;

    return isSegment(id) ? id : undefined;
}

function inCollection(workspaceId: string, rest: string[]): FileEntity | null {
    const last = rest.at(-1) ?? '';

    if (rest.length === 1 && last === COLLECTIONS_FILE) {
        return { area: 'collections', workspaceId, path: '' };
    }

    const folder = DIRECTORY_FILES.includes(last) ? rest.slice(0, -1) : undefined;
    const item = last.endsWith(COLLECTION_EXTENSION)
        ? [...rest.slice(0, -1), last.slice(0, -COLLECTION_EXTENSION.length)]
        : undefined;
    const segments = folder ?? item ?? [];

    return segments.length > 0 && segments.every((each) => SEGMENT.test(each))
        ? { area: 'collections', workspaceId, path: segments.join(SEPARATOR) }
        : null;
}

/**
 * A file of a tree at any depth, or the file of one of its levels: what changes it changes that
 * tree. `nameOf` answers the name a file is known by, or nothing when it is not of the tree.
 */
function inTree(
    area: 'doc' | 'model' | 'response',
    orderFile: string,
    nameOf: (fileName: string) => string | undefined,
): EntityIn {
    return (workspaceId, tail) => {
        const fileName = tail.at(-1) ?? '';
        const folders = tail.slice(0, -1);
        const levelFile = folders.length === 0 ? orderFile : FOLDER_FILE;
        const name = fileName === levelFile ? fileName : nameOf(fileName);

        return folders.every(isSegment) && name !== undefined ? { area, workspaceId, name } : null;
    };
}

const inModels = inTree('model', MODELS_ORDER_FILE, modelNameOfFile);
const inResponses = inTree('response', MODELS_ORDER_FILE, responseNameOfFile);

/** An environment or a connection: one yaml file named by its id, directly in its folder. */
function inYamlFolder(
    area: 'environment' | 'connection' | 'grpc-definition',
    workspaceId: string,
    tail: string[],
): FileEntity | null {
    const id = tail.length === 1 ? idOfYaml(tail[0]) : undefined;

    return id === undefined ? null : { area, workspaceId, id };
}

/** A saved schema is two files, its name in the yaml and its SDL beside it: either speaks for it. */
function inSchemas(workspaceId: string, tail: string[]): FileEntity | null {
    const name = tail.length === 1 ? tail[0] : undefined;
    const id = idOfYaml(name?.replace(SDL_EXTENSION, YAML));

    return id === undefined ? null : { area: 'graphql-schema', workspaceId, id };
}

/**
 * What each name directly inside a workspace holds. A map and not an object: the name comes
 * from a path on disk, and `constructor` must find nothing rather than the prototype.
 */
const ENTITY_IN_FOLDER: ReadonlyMap<string, EntityIn> = new Map<string, EntityIn>([
    [
        WORKSPACE_FILE,
        (workspaceId, tail) => (tail.length === 0 ? { area: 'workspace', workspaceId } : null),
    ],
    ['collections', inCollection],
    ['docs', inTree('doc', DOCS_ORDER_FILE, (name) => (isDocName(name) ? name : undefined))],
    // The shared responses are filed with the models, whose order files speak for both.
    [
        'models',
        (workspaceId, tail) => inModels(workspaceId, tail) ?? inResponses(workspaceId, tail),
    ],
    ['environments', (workspaceId, tail) => inYamlFolder('environment', workspaceId, tail)],
    ['connections', (workspaceId, tail) => inYamlFolder('connection', workspaceId, tail)],
    ['graphql-schemas', inSchemas],
    ['grpc-definitions', (workspaceId, tail) => inYamlFolder('grpc-definition', workspaceId, tail)],
]);

function inWorkspace(workspaceId: string, rest: string[]): FileEntity | null {
    const [folder = '', ...tail] = rest;
    const entityIn = ENTITY_IN_FOLDER.get(folder);

    return entityIn === undefined ? null : entityIn(workspaceId, tail);
}

/**
 * What a file of the repo is, in the words of the window: the item, the doc, the environment…
 * `path` is relative to the root with forward slashes, the way git and the watcher name it.
 * A file that is no entity (a body, a cookie jar, something the user dropped there) is `null`.
 */
export function entityOfPath(path: string): FileEntity | null {
    const [first, workspaceId, ...rest] = path.split(SEPARATOR);

    if (path === REPO_FILE) {
        return { area: 'repo' };
    }

    if (path === GLOBALS) {
        return { area: 'globals' };
    }

    return first === WORKSPACES && isSegment(workspaceId) ? inWorkspace(workspaceId, rest) : null;
}
