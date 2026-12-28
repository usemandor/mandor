import { join } from 'node:path';

import { freeName } from '@mandor/schema';
import { nameInText, readTextOrNull } from '@mandor/store-fs';

import { blobText } from '../repo/blob-text.js';
import { renamedText } from './renamed-text.js';
import { siblingNames } from './sibling-names.js';
import type { UndoBlock } from './undo-result.js';
import type { UndoPlan } from './undo-plan.js';

/** A file the plan brings back, and the blob it takes it from. */
export type Returning = { path: string; blob: string };

/** The text a planned file will have. */
async function plannedText(root: string, plan: UndoPlan, back: Returning): Promise<string> {
    return plan.writes.get(back.path) ?? (await blobText(root, back.blob));
}

/** A file coming back where other things have names, with its own. */
type Arrival = { back: Returning; text: string; name: string; taken: string[] };

async function arrivalOf(root: string, plan: UndoPlan, back: Returning): Promise<Arrival | null> {
    const taken = await siblingNames(root, back.path, plan.deletes);

    if (taken.length === 0) {
        return null;
    }

    const text = await plannedText(root, plan, back);

    return { back, text, name: nameInText(back.path, text), taken };
}

/** Whether the name it brings is one something else has today. */
async function clashes(root: string, { back, name, taken }: Arrival): Promise<boolean> {
    if (name === '' || freeName(name, taken) === name) {
        return false;
    }

    const today = await readTextOrNull(join(root, back.path));

    // A name it already has is not a new one, whoever else has it.
    return today === null || nameInText(back.path, today) !== name;
}

/** Plans it under a name nothing has, `given` included, or says it cannot be written so. */
function renamed(plan: UndoPlan, arrival: Arrival, given: string[]): UndoBlock | null {
    const { back, text, name, taken } = arrival;
    const free = freeName(name, [...taken, ...given]);
    const written = renamedText(back.path, text, free);

    if (written === null) {
        return { reason: 'name-taken', name };
    }

    given.push(free);
    plan.checkout.delete(back.path);
    plan.writes.set(back.path, written);

    return null;
}

/**
 * What the plan would bring back under a name something else has today. With `rename`, it comes
 * back under a free name and nothing of today is touched; without it, the clash is told.
 */
export async function nameClashes(
    root: string,
    plan: UndoPlan,
    returning: readonly Returning[],
    rename: boolean,
): Promise<UndoBlock[]> {
    const clashing: Arrival[] = [];
    // The names that stay as they are: no free name is one of them.
    const given: string[] = [];

    for (const back of returning) {
        const arrival = await arrivalOf(root, plan, back);

        if (arrival === null) {
            continue;
        }

        if (await clashes(root, arrival)) {
            clashing.push(arrival);
        } else {
            given.push(arrival.name);
        }
    }

    if (!rename) {
        return clashing.map(({ name }) => ({ reason: 'name-taken', name }));
    }

    return clashing.flatMap((arrival) => renamed(plan, arrival, given) ?? []);
}
