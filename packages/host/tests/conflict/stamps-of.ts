import { listConflicts } from '@mandor/store-fs';

import { askedOf, clashOfRecord } from '../../src/conflict/clash-of-record.js';
import { questionStamp } from '../../src/conflict/question-stamp.js';

/** What a window holds of a clash it has just read: the stamp of each question, by its id. */
export async function stampsOf(root: string, id: string): Promise<Record<string, string>> {
    const { conflicts } = await listConflicts(root);
    const kept = conflicts.find((each) => each.id === id);
    const clash = kept === undefined ? null : await clashOfRecord(root, kept.record, askedOf);

    const units = clash?.reading.units ?? [];

    return Object.fromEntries(units.map(({ id, asks }) => [id, questionStamp(asks)]));
}
