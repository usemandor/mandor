import { collectionStore, exampleItemOf, examplePartsOf, itemPartsOf } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import {
    exampleKey,
    exampleKeys,
    examplesApart,
    uniqueExampleName,
    type RequestExample,
} from '@mandor/schema';

import { exampleOnDisk } from './example-on-disk.js';
import { followExample, resourceOf } from './example-operations.js';
import { inExampleTurn, type ExampleWriter } from './write-example-parts.js';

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

function calling(
    examples: readonly RequestExample[],
    ref: string | undefined,
): RequestExample | undefined {
    return ref === undefined ? undefined : examples.find((each) => each.$ref === ref);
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
        const called = calling(disk.examples, example.$ref);

        // One that calls the response already needs no second call: the move only takes this one.
        if (called !== undefined) {
            name = called.name;

            return disk;
        }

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
