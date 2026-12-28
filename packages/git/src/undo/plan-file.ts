import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import { mergeFile } from '@mandor/merge';
import { hasConflict, readTextOrNull } from '@mandor/store-fs';

import type { ChangedFile } from '../history/history-entry.js';
import { sideText } from '../repo/blob-text.js';
import { holdsVariables, secretSafeSides } from './secret-safe.js';
import type { UndoBlockReason } from './undo-result.js';
import type { UndoPlan } from './undo-plan.js';
import { verdictOf, type Verdict } from './verdict.js';

/** What planning one file leaves: nothing to say, or why it cannot be taken back. */
type Planned = UndoBlockReason | null;

type Step = (root: string, plan: UndoPlan, file: ChangedFile) => Promise<Planned>;

/** Git brings a file back byte for byte, which a text read and written again may not keep. */
async function asItWas(root: string, file: ChangedFile, text: string): Promise<boolean> {
    return !holdsVariables(file.path) && text === (await sideText(root, file.before));
}

/** Git brings the file as it was; one with variables is written here, without its secrets. */
async function bringBack(root: string, plan: UndoPlan, file: ChangedFile): Promise<Planned> {
    // What was deleted comes back in bulk and is looked at once it is on disk.
    if (!holdsVariables(file.path) && file.status === 'deleted') {
        plan.checkout.add(file.path);

        return null;
    }

    const sides = await secretSafeSides(root, file, true);

    if (sides === null) {
        return 'unreadable';
    }

    if (await asItWas(root, file, sides.before)) {
        plan.checkout.add(file.path);

        return null;
    }

    if (sides.before !== (await readTextOrNull(join(root, file.path)))) {
        plan.writes.set(file.path, sides.before);
    }

    return null;
}

/** The file changed since: what the change did comes out, and what was done later stays. */
async function mergeBack(root: string, plan: UndoPlan, file: ChangedFile): Promise<Planned> {
    const sides = await secretSafeSides(root, file, true);
    const today = await readTextOrNull(join(root, file.path));

    if (sides === null) {
        return 'unreadable';
    }

    const { text, conflicts } = mergeFile({
        path: file.path,
        base: sides.after,
        ours: today,
        theirs: sides.before,
    });

    if (conflicts.length > 0 || text === null) {
        return 'conflict';
    }

    if (text !== today) {
        plan.writes.set(file.path, text);
    }

    return null;
}

function told(reason: UndoBlockReason): Step {
    return () => Promise.resolve(reason);
}

const STEPS: Record<Verdict, Step> = {
    'bring-back': bringBack,
    merge: mergeBack,
    delete: (_root, plan, file) => {
        plan.deletes.add(file.path);

        return Promise.resolve(null);
    },
    nothing: () => Promise.resolve(null),
    occupied: told('occupied'),
    'changed-since': told('changed-since'),
    conflict: told('conflict'),
    'in-conflict': told('in-conflict'),
    'name-taken': told('name-taken'),
    unreadable: told('unreadable'),
};

function isFolder(path: string): Promise<boolean> {
    return stat(path).then(
        (found) => found.isDirectory(),
        () => false,
    );
}

/** Adds to the plan what taking one file back asks for, given the id of its text today. */
export async function planFile(
    root: string,
    plan: UndoPlan,
    file: ChangedFile,
    now: string | null,
): Promise<Planned> {
    const verdict = (await hasConflict(root, file.path)) ? 'in-conflict' : verdictOf(file, now);
    const blocked = verdict === 'bring-back' && (await isFolder(join(root, file.path)));

    return STEPS[blocked ? 'occupied' : verdict](root, plan, file);
}
