import {
    FormatInputError,
    maskNumbers,
    nameOr,
    namedApart,
    withoutByteOrderMark,
    type InteropFile,
    type InteropRead,
} from '@mandor/interop-core';

import { parseInsomniaDocument } from '../document/parse-insomnia-document.js';
import { collectionResourcesOf } from './collection-resources.js';
import { connectionResourcesOf } from './connection-resources.js';
import { workspaceResourcesOf } from './environment-resources.js';
import { type IsConnection, isWebSocket } from './is-connection.js';

/** What one file says, the digits of its long numbers back. */
function documentsOf(file: InteropFile) {
    const mask = maskNumbers(withoutByteOrderMark(file).text);

    return mask.restore(parseInsomniaDocument(mask.text));
}

function readInsomnia(files: readonly InteropFile[], isConnection: IsConnection): InteropRead {
    const parsed = files.flatMap(documentsOf);
    const [first] = parsed;

    if (first === undefined) {
        throw new FormatInputError(['there is no file to read']);
    }

    const documents = namedApart(parsed, 'Insomnia');

    return {
        name: nameOr(first.name, 'Insomnia'),
        resources: [
            ...workspaceResourcesOf(documents),
            ...connectionResourcesOf(documents, isConnection),
            ...documents.flatMap((document) => collectionResourcesOf(document, isConnection)),
        ],
    };
}

/**
 * An Insomnia import: the files the user picked, each one a collection with its environments
 * (v4 or v5, JSON or YAML). Each collection becomes a collection of the workspace, its base
 * environment the variables of that collection and the others its environments. The
 * workspace takes its name from the first collection. `isConnection` says which nodes are
 * connections for the app that reads.
 */
export function readFiles(
    files: readonly InteropFile[],
    isConnection: IsConnection = isWebSocket,
): Promise<InteropRead> {
    return Promise.resolve().then(() => readInsomnia(files, isConnection));
}
