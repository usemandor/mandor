import { listConflicts } from '@mandor/store-fs';

import { clashOfRecord } from '../../src/conflict/clash-of-record.js';

/** What a window holds of a clash it has just read: the stamp of each question, by its id. */
export async function stampsOf(root: string, id: string): Promise<Record<string, string>> {
    const { conflicts } = await listConflicts(root);
    const kept = conflicts.find((each) => each.id === id);
    const clash = kept === undefined ? null : await clashOfRecord(root, kept.record);

    return Object.fromEntries((clash?.conflicts ?? []).map((each) => [each.id, each.stamp]));
}
