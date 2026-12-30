import { posix } from 'node:path';

import { claimOfHeld, modelFingerprint, followedClaim } from '@mandor/interop-core';
import {
    parseCollectionItem,
    parseConnection,
    parseFolderSettings,
    parseModelFile,
} from '@mandor/schema';
import type { Document } from 'yaml';

import { COLLECTION_DEFINITION_FILE, FOLDER_FILE } from '../collection/collection-path.js';
import { documentTextWith } from '../disk/document-text.js';
import { parsedRead } from '../disk/read-document.js';
import { itemFingerprint } from '../import/existing-nodes.js';
import { ownFingerprint, ownFolderFingerprint } from '../import/own-collection.js';
import { entityOfPath } from '../repo/entity-of-path.js';

/** What a file says an import wrote, and the hash of what it holds now. */
type Claimed = { claimed: string | undefined; held: string };

type Claim = { key: 'origin' | 'importOrigin'; of: (input: unknown) => Claimed };

/** A collection and a folder, told apart by the name of the file that speaks for them. */
const OF_LEVEL: ReadonlyMap<string, Claim> = new Map<string, Claim>([
    [
        COLLECTION_DEFINITION_FILE,
        {
            key: 'importOrigin',
            of: (input) => {
                const settings = parseFolderSettings(input);

                return {
                    claimed: settings.importOrigin?.fingerprint,
                    held: ownFingerprint(settings),
                };
            },
        },
    ],
    [
        FOLDER_FILE,
        {
            key: 'importOrigin',
            of: (input) => {
                const settings = parseFolderSettings(input);

                return {
                    claimed: settings.importOrigin?.fingerprint,
                    held: ownFolderFingerprint(settings),
                };
            },
        },
    ],
]);

/** Each other file that writes schemas down, by what it is. */
const OF_AREA: ReadonlyMap<string, Claim> = new Map<string, Claim>([
    [
        'collections',
        {
            key: 'origin',
            of: (input) => {
                const item = parseCollectionItem(input);

                return { claimed: item.origin?.fingerprint, held: itemFingerprint(item) };
            },
        },
    ],
    [
        'connection',
        {
            key: 'origin',
            of: (input) => {
                const connection = parseConnection(input);
                const held = claimOfHeld('connection', connection.name, connection);

                return { claimed: connection.origin?.fingerprint, held };
            },
        },
    ],
    [
        'model',
        {
            key: 'origin',
            of: (input) => {
                const model = parseModelFile(input);

                return { claimed: model.origin?.fingerprint, held: modelFingerprint(model) };
            },
        },
    ],
]);

function claimOfFile(path: string): Claim | undefined {
    return OF_LEVEL.get(posix.basename(path)) ?? OF_AREA.get(entityOfPath(path)?.area ?? '');
}

function read(path: string, text: string, claim: Claim): Claimed | undefined {
    const said = parsedRead(path, text, claim.of);

    return said.ok ? said.value : undefined;
}

/**
 * The text of a file a rename wrote over. What held exactly what an import wrote claims what it
 * holds now, so calling a model by its new name is no edit of a person; what they had edited,
 * a level in one part or the other, keeps its claim, and stays edited.
 */
export function claimFollowed(
    file: { path: string; text: string; document: Document },
    renamed: string,
): string {
    const claim = claimOfFile(file.path);
    const before = claim && read(file.path, file.text, claim);

    if (claim === undefined || before?.claimed === undefined) {
        return renamed;
    }

    // The document is the one `renamed` was written from, and a new name keeps a file readable.
    const after = claim.of(file.document.toJS());

    const followed = followedClaim(before.claimed, before.held, after.held);

    if (followed === before.claimed) {
        return renamed;
    }

    file.document.setIn([claim.key, 'fingerprint'], followed);

    return documentTextWith(file.document, {});
}
