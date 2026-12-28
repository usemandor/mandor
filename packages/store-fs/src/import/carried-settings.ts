import { z } from 'zod';

import { CLAIM_PARTS, partsApart, type ClaimPart } from '@mandor/interop-core';
import {
    authConfigSchema,
    plainVariableSchema,
    requestLineSchema,
    requestScriptsSchema,
    responseCodeOf,
    responseExampleSchema,
    type FolderSettings,
    type ItemOrigin,
    type RequestLine,
    type ResponseExample,
} from '@mandor/schema';

import type { FolderSettingsPatch } from '../collection/write-folder-settings.js';
import { documentOver, documentOverVariables } from './document-over.js';
import { ownAuthOf, type OwnedSettings } from './own-collection.js';
import type { WritableEntry } from './writable-entry.js';

const variablesSchema = z.array(plainVariableSchema);
const headersSchema = z.array(requestLineSchema);
const responsesSchema = z.array(responseExampleSchema);

/** What the entry brings for its level, each key read the way the file reads it. */
export function carriedBy(entry: Pick<WritableEntry, 'resource'>) {
    const fields = entry.resource.fields;
    const { description } = fields;
    const rawAuth = fields['auth'];

    return {
        description: typeof description === 'string' ? description : undefined,
        variables: variablesSchema.parse(fields['variables'] ?? []),
        // `inherit` is the default of a level: it brings none.
        auth: ownAuthOf(rawAuth === undefined ? undefined : authConfigSchema.parse(rawAuth)),
        headers: headersSchema.parse(fields['headers'] ?? []),
        scripts: requestScriptsSchema.parse(fields['scripts'] ?? {}),
        responses: responsesSchema.parse(fields['responses'] ?? []),
    };
}

function listOrNone<Item>(list: Item[]): Item[] | undefined {
    return list.length === 0 ? undefined : list;
}

/** The keys one write sets: a level that brings nothing of a key leaves none in its file. */
export function settingsPatchOf(carried: ReturnType<typeof carriedBy>) {
    return {
        description: carried.description,
        variables: listOrNone(carried.variables),
        auth: carried.auth,
        headers: listOrNone(carried.headers),
        scripts: Object.keys(carried.scripts).length === 0 ? undefined : carried.scripts,
        responses: listOrNone(carried.responses),
    };
}

function headerName(line: RequestLine): string {
    return line.key.toLowerCase();
}

/** The answers of one code are one decision: the document takes the place of all of them. */
function responseCode(response: ResponseExample): string {
    return responseCodeOf(response.status);
}

/**
 * What replacing writes over settings a person set: what the document brings takes their place,
 * and what only they have (a setting, a variable, a header, a script, a response) stays.
 */
export function replacingPatchOf(
    held: FolderSettings,
    carried: ReturnType<typeof carriedBy>,
): FolderSettingsPatch {
    const scripts = { ...held.scripts, ...carried.scripts };

    return {
        description: carried.description ?? held.description,
        variables: listOrNone(documentOverVariables(held.variables ?? [], carried.variables)),
        auth: carried.auth ?? held.auth,
        headers: listOrNone(documentOver(held.headers ?? [], carried.headers, headerName)),
        scripts: Object.keys(scripts).length === 0 ? undefined : scripts,
        responses: listOrNone(documentOver(held.responses ?? [], carried.responses, responseCode)),
    };
}

const PART_OF: Record<ClaimPart, (level: OwnedSettings) => OwnedSettings> = {
    settings: (level) => ({ ...level, responses: undefined }),
    responses: ({ responses }) => ({ responses }),
};

/** Whether a level declares anything an import could have written. */
export function holdsSettings(level: OwnedSettings): boolean {
    const lists = [level.variables, level.headers, level.responses];
    const writesScripts = Object.keys(level.scripts ?? {}).length > 0;

    return (
        level.description !== undefined ||
        level.auth !== undefined ||
        writesScripts ||
        lists.some((list) => (list ?? []).length > 0)
    );
}

/** The parts of its claim a level declares something of. */
export function heldParts(level: OwnedSettings): ClaimPart[] {
    return CLAIM_PARTS.filter((part) => holdsSettings(PART_OF[part](level)));
}

/** What this source last wrote of the level, by the claim its file keeps; none without one. */
export function claimBy(file: FolderSettings, origin: ItemOrigin | undefined): string | undefined {
    const written = file.importOrigin;
    const same = written?.kind === origin?.kind && written?.sourceId === origin?.sourceId;

    return same ? written?.fingerprint : undefined;
}

/**
 * The parts of the level a person edited, the one answer every part of an import takes. What this
 * source claimed and no longer reads the same was edited, emptied too; with no claim of this
 * source, whatever the file holds is theirs.
 */
export function editedParts(
    file: FolderSettings,
    origin: ItemOrigin | undefined,
    hash: string,
): ClaimPart[] {
    const claim = claimBy(file, origin);

    return claim === undefined ? heldParts(file) : partsApart(claim, hash);
}

/** The claim written beside what the import owns, hashed the way the next import will. */
export function claimOf(origin: ItemOrigin | undefined, hash: string): ItemOrigin | undefined {
    return origin === undefined || hash === ''
        ? undefined
        : { kind: origin.kind, sourceId: origin.sourceId, fingerprint: hash };
}
