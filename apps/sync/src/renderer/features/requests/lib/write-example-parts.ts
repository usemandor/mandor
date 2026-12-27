import { itemPartsOf, loadCollection } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import type { RequestItem } from '@mandor/schema';
import { bridge } from '@mandor/shell';

import { requestsStore } from '../requests-store.js';

import { requestOf } from './load-request.js';

/** The parts of a request that belong to its examples; the rest of the file is not touched. */
export type ExampleParts = Pick<RequestItem, 'examples'>;

/** What the window shows of the item agrees with the file at once: its draft too, if it has one. */
function patchWindow(itemResource: string, parts: ExampleParts): void {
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

/** When the last change asked of each request is over, well or badly. */
const TURNS = new Map<string, Promise<unknown>>();

/** Writes the examples of a request from inside a turn that already holds it. */
export type ExampleWriter = (
    itemResource: string,
    change: (parts: ExampleParts) => ExampleParts | null,
) => Promise<ErrorCode | null>;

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
    const turn = Promise.allSettled(before).then(() => work(writeInTurn));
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
 * again, so the examples under the request are the ones now on disk. Answers the code of the
 * refusal, or nothing once it is written.
 */
export function writeExampleParts(
    itemResource: string,
    change: (parts: ExampleParts) => ExampleParts | null,
): Promise<ErrorCode | null> {
    return inExampleTurn([itemResource], (write) => write(itemResource, change));
}

async function writeInTurn(
    itemResource: string,
    change: (parts: ExampleParts) => ExampleParts | null,
): Promise<ErrorCode | null> {
    const parts = itemPartsOf(itemResource);

    if (parts === null) {
        return null;
    }

    const read = await bridge.collections.readItem({
        path: parts.path,
        workspaceId: parts.workspaceId,
    });

    if (!read.ok) {
        return read.error.code;
    }

    const disk = requestOf(read.value);

    if (disk === null) {
        return 'fs-read';
    }

    const next = change({ examples: disk.examples });

    if (next === null) {
        return 'not-found';
    }

    const written = await bridge.collections.writeItem({
        fields: {
            examples: next.examples.length === 0 ? undefined : next.examples,
            kind: disk.kind,
            name: disk.name,
            // An old file kept a schema per status here; its examples were read carrying them.
            ...(Object.hasOwn(read.value, 'responseSchemas') && { responseSchemas: undefined }),
        },
        path: parts.path,
        workspaceId: parts.workspaceId,
    });

    if (!written.ok) {
        return written.error.code;
    }

    patchWindow(itemResource, next);
    // The tree lists the examples under their request, and a write of the window is not one it hears.
    await loadCollection(parts.workspaceId, [parts.path]);

    return null;
}
