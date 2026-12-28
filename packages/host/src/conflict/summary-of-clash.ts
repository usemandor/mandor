import { join } from 'node:path';

import type { ConflictSummary } from '@mandor/ipc';
import { readParts } from '@mandor/merge';
import type { ChangedEntity, ConflictRecord } from '@mandor/schema';
import {
    collectionDefinitionFile,
    readTextOrNull,
    repoRelative,
    workspaceFile,
} from '@mandor/store-fs';

import { nameOnDisk } from '../repo/name-on-disk.js';
import type { Clash } from './clash-of-record.js';

const METHOD = /^[A-Z]+$/u;

/** The parts of an entity that clash: the first step of the path of each question. */
function sectionsOf({ reading }: Clash): string[] {
    const firsts = reading.units.map(({ id }) => id.split('#')[0]?.split('/')[0] ?? '');

    return [...new Set(firsts.filter((first) => first !== ''))];
}

/** The name of the collection it sits in; `''` outside one. */
async function collectionOf(root: string, entity: ChangedEntity): Promise<string> {
    if (entity.area !== 'collections' || entity.path === '') {
        return '';
    }

    const [id = ''] = entity.path.split('/');
    const file = collectionDefinitionFile(root, entity.workspaceId, id);

    return nameOnDisk(root, repoRelative(root, file));
}

/** The names a person finds it under. A name that cannot be read is left out. */
async function placeOf(root: string, entity: ChangedEntity): Promise<ConflictSummary['place']> {
    if (!('workspaceId' in entity)) {
        return {};
    }

    const file = workspaceFile(root, entity.workspaceId);
    const workspace = await nameOnDisk(root, repoRelative(root, file));
    const collection = await collectionOf(root, entity);

    return {
        ...(workspace === '' ? {} : { workspace }),
        ...(collection === '' ? {} : { collection }),
    };
}

/** The method a request has, from this copy or, when it was deleted here, from the other. */
async function methodOf(root: string, { path, theirs }: ConflictRecord): Promise<string> {
    const text = (await readTextOrNull(join(root, path))) ?? theirs;
    const url = readParts(path, text).find((part) => part.name === 'url');
    const method = url?.lines[0]?.text.split(' ')[0] ?? '';

    return METHOD.test(method) ? method : '';
}

/** A clash as a row of the list. */
export async function summaryOfClash(
    root: string,
    id: string,
    record: ConflictRecord,
    clash: Clash,
): Promise<ConflictSummary> {
    const method = await methodOf(root, record);

    return {
        id,
        entity: clash.entity,
        name: clash.name,
        sections: sectionsOf(clash),
        source: record.source,
        at: record.at,
        place: await placeOf(root, clash.entity),
        ...(method === '' ? {} : { method }),
        open: clash.reading.units.length,
    };
}
