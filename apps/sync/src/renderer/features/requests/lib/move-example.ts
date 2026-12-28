import {
    collectionStore,
    exampleItemOf,
    examplePartsOf,
    itemPartsOf,
    readItemFile,
} from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import {
    exampleKey,
    exampleKeys,
    examplesApart,
    uniqueExampleName,
    type RequestExample,
} from '@mandor/schema';

import { followExample, resourceOf } from './example-operations.js';
import { requestOf } from './load-request.js';
import { inExampleTurn, type ExampleWriter } from './write-example-parts.js';

type ExampleOnDisk = { code: ErrorCode | null } | { example: RequestExample | undefined };

async function exampleOnDisk(item: string, key: string): Promise<ExampleOnDisk> {
    const parts = itemPartsOf(item);

    if (parts === null) {
        return { example: undefined };
    }

    const read = await readItemFile(parts);

    if (read === null) {
        return { code: null };
    }

    if (!read.ok) {
        return { code: read.error.code };
    }

    const disk = requestOf(read.value);

    if (disk === null) {
        return { code: 'fs-read' };
    }

    return { example: examplesApart(disk.examples)[exampleKeys(disk.examples).indexOf(key)] };
}

type Carried = { code: ErrorCode | null } | { name: string };

/** Reads and carries in one turn, so what was saved just before the move goes with it. */
function carryInTurn(from: { item: string; key: string }, target: string): Promise<Carried | null> {
    return inExampleTurn([from.item, target], async (write) => {
        const found = await exampleOnDisk(from.item, from.key);

        if ('code' in found) {
            return found;
        }

        return found.example === undefined ? null : carry(write, found.example, from, target);
    });
}

/** Writes the example at the destination, then takes it from where it was. Answers its new name. */
async function carry(
    write: ExampleWriter,
    example: RequestExample,
    from: { item: string; key: string },
    target: string,
): Promise<Carried> {
    let name = example.name;
    const arrived = await write(target, (disk) => {
        name = uniqueExampleName(disk.examples, example.name);

        return { examples: [...disk.examples, { ...example, name }] };
    });

    if (!arrived.written) {
        return { code: arrived.code };
    }

    const taken = await write(from.item, (disk) => {
        const keys = exampleKeys(disk.examples);

        return {
            examples: examplesApart(disk.examples).filter((_, at) => keys[at] !== from.key),
        };
    });

    return taken.code === null ? { name } : { code: taken.code };
}

/**
 * Carries an example to another request, under a name free there. It is written at the destination
 * first and only then taken from where it was, so a refusal halfway leaves two copies and never
 * none. Its tab, draft and answer follow it, and the destination opens to show where it landed.
 */
export async function moveExample(resource: string, target: string): Promise<ErrorCode | null> {
    const parts = examplePartsOf(resource);
    const item = exampleItemOf(resource);
    const destination = itemPartsOf(target);

    if (parts === null || item === null || destination === null || item === target) {
        return null;
    }

    const carried = await carryInTurn({ item, key: parts.key }, target);

    if (carried === null) {
        return 'not-found';
    }

    if ('code' in carried) {
        return carried.code;
    }

    const moved = resourceOf(target, exampleKey(carried.name));

    if (moved !== null) {
        followExample(resource, moved, carried.name);
    }

    collectionStore.getState().openExamples(destination.workspaceId, destination.path, true);

    return null;
}
