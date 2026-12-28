import { itemPartsOf, loadCollection, readItemFile, writeItemFile } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import type { RequestItem, SendableItem } from '@mandor/schema';
import { followingMoves } from '@mandor/shell';

import { requestsStore } from '../requests-store.js';

import { requestOf } from './load-request.js';

/** The parts of a request that belong to its examples; the rest of the file is not touched. */
export type ExampleParts = Pick<RequestItem, 'examples' | 'notInheritedResponses'>;

/** What the window shows of the item agrees with the file at once: its draft too, if it has one. */
export function patchShownParts(itemResource: string, parts: Partial<ExampleParts>): void {
    const state = requestsStore.getState();
    const shown = state.requests[itemResource];
    const pending = state.pendings[itemResource];

    if (shown !== undefined) {
        state.setRequest(itemResource, { ...shown, ...parts });
    }

    if (pending !== undefined) {
        state.setPending(itemResource, {
            before: pending.before === undefined ? undefined : { ...pending.before, ...parts },
            request: { ...pending.request, ...parts },
        });
    }
}

/** The request as its file has it now, or why there is nothing to write on. */
async function requestOnDisk(
    parts: Parameters<typeof readItemFile>[0],
): Promise<ExamplesWritten | { disk: SendableItem; fields: object }> {
    const read = await readItemFile(parts);

    if (read === null) {
        return NOT_THERE;
    }

    if (!read.ok) {
        return refusedWith(read.error.code);
    }

    const disk = requestOf(read.value);

    return disk === null ? refusedWith('fs-read') : { disk, fields: read.value };
}

/** What goes back to the file: its examples, and what it takes to write them. */
function fieldsOf(read: object, disk: SendableItem, next: ExampleParts) {
    return {
        examples: next.examples.length === 0 ? undefined : next.examples,
        // A change that says nothing of what is set aside leaves the file as it was.
        ...(Object.hasOwn(next, 'notInheritedResponses') && {
            notInheritedResponses: next.notInheritedResponses,
        }),
        kind: disk.kind,
        name: disk.name,
        // An old file kept a schema per status here; its examples were read carrying them.
        ...(Object.hasOwn(read, 'responseSchemas') && { responseSchemas: undefined }),
    };
}

/** When the last change asked of each request is over, well or badly. */
const TURNS = new Map<string, Promise<unknown>>();

/** Writes the examples of a request from inside a turn that already holds it. */
export type ExampleWriter = (
    itemResource: string,
    change: (parts: ExampleParts) => ExampleParts | null,
) => Promise<ExamplesWritten>;

/**
 * Whether the file took the change. Not written and no code is a request that was never filed or
 * was taken away meanwhile: whoever asked for that already said so.
 */
export type ExamplesWritten = { written: boolean; code: ErrorCode | null };

const NOT_THERE: ExamplesWritten = { written: false, code: null };

function refusedWith(code: ErrorCode): ExamplesWritten {
    return { written: false, code };
}

/**
 * Runs `work` once every change asked before it on any of those requests is over: a change reads
 * the file and writes it whole, so two at once would keep only the later one. The place in line
 * is taken as it is asked, so changes land in the order they were made, and one that is refused
 * or fails gives its turn back all the same.
 */
export async function inExampleTurn<T>(
    items: readonly string[],
    work: (write: ExampleWriter) => Promise<T>,
): Promise<T> {
    const before = items.flatMap((item) => TURNS.get(item) ?? []);
    // Followed from now: a request moved while this waits its turn is written where it went.
    const turn = followingMoves(() => Promise.allSettled(before).then(() => work(writeInTurn)));
    const over = Promise.allSettled([turn]);

    for (const item of items) {
        TURNS.set(item, over);
    }

    try {
        return await turn;
    } finally {
        for (const item of items.filter((each) => TURNS.get(each) === over)) {
            TURNS.delete(item);
        }
    }
}

/**
 * The one place that writes the examples of a request, each with the schema of its answer. It
 * reads the file fresh, so what another view saved a moment ago is not stepped on, hands the
 * examples to `change`, and writes back only them. A change that answers `null` found the file
 * without what it was for: nothing is written, and that is what is answered. The request draft in
 * the window and the file's other keys are not its business. Once it is written the tree is read
 * again, so the examples under the request are the ones now on disk.
 */
export function writeExampleParts(
    itemResource: string,
    change: (parts: ExampleParts) => ExampleParts | null,
): Promise<ExamplesWritten> {
    return inExampleTurn([itemResource], (write) => write(itemResource, change));
}

async function writeInTurn(
    itemResource: string,
    change: (parts: ExampleParts) => ExampleParts | null,
): Promise<ExamplesWritten> {
    const parts = itemPartsOf(itemResource);

    if (parts === null) {
        return NOT_THERE;
    }

    const found = await requestOnDisk(parts);

    if ('written' in found) {
        return found;
    }

    const { disk, fields } = found;
    const next = change({
        examples: disk.examples,
        notInheritedResponses: disk.notInheritedResponses,
    });

    if (next === null) {
        return refusedWith('not-found');
    }

    const written = await writeItemFile({ fields: fieldsOf(fields, disk, next), ...parts });

    if (written === null) {
        return NOT_THERE;
    }

    if (!written.ok) {
        return refusedWith(written.error.code);
    }

    patchShownParts(itemResource, next);
    // The tree lists the examples under their request, and a write of the window is not one it hears.
    await loadCollection(parts.workspaceId, [parts.path]);

    return { written: true, code: null };
}
