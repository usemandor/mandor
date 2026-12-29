import { basename, join } from 'node:path';

import {
    answerOf,
    type CollectionItem,
    isResponseName,
    namedResponses,
    parseResponseFile,
    type ResponseContent,
    RESPONSE_SUFFIX,
    responseFileName,
    responseNameOfFile,
    withSharedResponses,
} from '@mandor/schema';
import type { Document } from 'yaml';

import { fileExists } from '../disk/file-exists.js';
import { FileReadError } from '../disk/file-read-error.js';
import { inGroups } from '../disk/in-groups.js';
import { readDocument } from '../disk/read-document.js';
import { treeFilePaths } from '../tree/tree-entries.js';
import { folderOfTreeFile, treeDir, treeFile } from '../tree/tree-path.js';
import { ModelMissingError } from '../named-model/model-missing-error.js';
import { modelsSpace } from '../named-model/models-space.js';

/** A shared response as a person reads it: what it says, not the import that wrote it. */
export type SharedResponse = Omit<ResponseContent, 'origin'> & { name: string; folder: string };

type ResponseDocument = { file: string; document: Document; value: ResponseContent };

/** The file of a response found by its name. One that is missing or unreadable is refused. */
export async function readResponseDocument(
    root: string,
    workspaceId: string,
    name: string,
): Promise<ResponseDocument> {
    const file = treeFile(modelsSpace(root, workspaceId), responseFileName(name));
    const read = await readDocument(file, parseResponseFile);

    if (!read.ok) {
        const there = await fileExists(file);

        throw there
            ? new FileReadError(read.warning)
            : new ModelMissingError(file, name, 'response');
    }

    return { file, document: read.document, value: read.value };
}

/** One shared response, found by its name in whichever folder holds it. */
export async function readResponse(
    root: string,
    workspaceId: string,
    name: string,
): Promise<SharedResponse> {
    const { value } = await readResponseDocument(root, workspaceId, name);
    const folder = folderOfTreeFile(modelsSpace(root, workspaceId), responseFileName(name));

    return { name, folder, ...answerOf(value) };
}

/**
 * What the file of every shared response holds, by its name. One nobody can read is not there:
 * whoever calls it is told it is missing.
 */
export async function readResponseContents(
    root: string,
    workspaceId: string,
): Promise<ReadonlyMap<string, ResponseContent>> {
    const top = treeDir(modelsSpace(root, workspaceId));
    const paths = await treeFilePaths(top, (file) => responseNameOfFile(file) !== undefined);
    const read = await inGroups(paths, async (path) => {
        const document = await readDocument(join(top, path), parseResponseFile);
        const name = basename(path).slice(0, -RESPONSE_SUFFIX.length);

        return document.ok ? [[name, document.value] as const] : [];
    });

    // The first file of a name claims it, and a map keeps the last it is given.
    return new Map(read.flat().reverse());
}

/** The item with the shared responses it calls answered; only those are read. */
export async function withResponsesOnDisk(
    root: string,
    workspaceId: string,
    item: CollectionItem,
): Promise<CollectionItem> {
    // A hand edit can name anything; only a name a file can have is looked for.
    const names = namedResponses(item).filter(isResponseName);

    if (names.length === 0) {
        return item;
    }

    const top = modelsSpace(root, workspaceId);
    const read = await inGroups(names, async (name) => {
        const file = treeFile(top, responseFileName(name));
        const document = await readDocument(file, parseResponseFile);

        return document.ok ? [[name, document.value] as const] : [];
    });

    return withSharedResponses(item, new Map(read.flat()));
}
