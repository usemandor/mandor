import { join } from 'node:path';

import { type FileInput, questionsOf } from '@mandor/merge';
import type { ChangedEntity, ConflictRecord } from '@mandor/schema';
import { entityOfPath, nameInText, readTextOrNull } from '@mandor/store-fs';

import { nameOnDisk } from '../repo/name-on-disk.js';

/** The least a reading of a clash says: what there is to answer. */
export type AskedUnits = { units: readonly { id: string; asks: string }[] };

/** A clash that still has a question: its entity, its name, its texts and what was read. */
export type Clash<Reading extends AskedUnits = AskedUnits> = {
    entity: ChangedEntity;
    name: string;
    sides: FileInput;
    reading: Reading;
};

/** Only what a clash asks: the list counts it and reads nothing for a person. */
export function askedOf(sides: FileInput): AskedUnits | undefined {
    const units = questionsOf(sides);

    return units.length === 0 ? undefined : { units };
}

/**
 * The name a person knows the clashed file by: the one it carries on disk now, as the other side
 * wrote it or as it was before. A file that carries none is read once more from disk, which gives
 * the order of a collection the name of its workspace; `''` when there is no name to give.
 */
async function nameOfClash(
    root: string,
    record: ConflictRecord,
    ours: string | null,
): Promise<string> {
    const named = [ours, record.theirs, record.base]
        .map((text) => (text === null ? '' : nameInText(record.path, text)))
        .find((name) => name !== '');

    return named ?? (await nameOnDisk(root, record.path));
}

/**
 * Works the questions of a record out again. «Mine» is the file as it is on disk now, so what
 * was edited after the provisional version counts, and a record whose questions are all
 * answered has none left: it answers `null`. A file that is gone is a side that is not there;
 * one that is there and cannot be read is a failure, never a side that was deleted.
 */
export async function clashOfRecord<Reading extends AskedUnits>(
    root: string,
    record: ConflictRecord,
    read: (sides: FileInput) => Reading | undefined,
): Promise<Clash<Reading> | null> {
    const ours = await readTextOrNull(join(root, record.path));
    const { path, base, theirs } = record;
    const sides = { path, base, ours, theirs };
    const reading = read(sides);

    if (reading === undefined) {
        return null;
    }

    // A file out of the shape of a repo is still a clash: it is listed as the repo's own.
    const entity = entityOfPath(record.path) ?? { area: 'repo' as const };

    return { entity, name: await nameOfClash(root, record, ours), sides, reading };
}
