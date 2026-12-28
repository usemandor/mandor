import { itemNameOf, itemPartsOf, writeItemFile } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { createPendingWrites, onOriginLeft } from '@mandor/shell';

import { tellItemWritten } from './item-written.js';

type Fields = Parameters<typeof writeItemFile>[0]['fields'];

/** Where the edited items of one kind live in the window, and what of them goes to their file. */
type Screen<Item> = {
    shown: (resource: string) => Item | undefined;
    show: (resource: string, item: Item) => void;
    fieldsOf: (item: Item, name: string) => Fields;
};

/** The writes of one item not answered yet: what its file holds, and what was typed last. */
type Typing<Item> = { onFile: Item | undefined; last: Item };

type ItemWrite<Item> = { item: Item; typing: Typing<Item>; onError: (code: ErrorCode) => void };

type Taken = NonNullable<Awaited<ReturnType<typeof writeItemFile>>>;

type ItemWrites<Item> = {
    schedule: (resource: string, item: Item, onError: (code: ErrorCode) => void) => void;
    flush: (resource: string) => Promise<void>;
};

/**
 * Puts an edited item on disk once the typing stops. There is no dirty mark, no save button and
 * no question on the way out, because every change is already on its way to the file.
 *
 * A refusal hands the code over to be told as a toast and puts the item back to what its file
 * holds, unless something was typed since: that stays on screen, on its own way to the file.
 */
export function createItemWrites<Item extends { name: string }>({
    shown,
    show,
    fieldsOf,
}: Screen<Item>): ItemWrites<Item> {
    const typed = new Map<string, Typing<Item>>();

    async function write(resource: string, { item, typing, onError }: ItemWrite<Item>) {
        const parts = itemPartsOf(resource);

        if (parts === null) {
            return;
        }

        // The name the file takes decides whether the event written on the item is its own.
        const name = itemNameOf(resource, item.name);
        const result = await writeItemFile({
            fields: fieldsOf(item, name),
            path: parts.path,
            workspaceId: parts.workspaceId,
        });

        // Nothing there to write on: whoever refused it or took it away already said so.
        if (result !== null) {
            answered(resource, { item, typing, onError }, result);
        }

        forgetAnswered(resource, item, typing);
    }

    function answered(resource: string, { item, typing, onError }: ItemWrite<Item>, result: Taken) {
        if (result.ok) {
            typing.onFile = item;
            tellItemWritten(resource, 'tab');

            return;
        }

        putBack(resource, item, typing.onFile);
        onError(result.error.code);
    }

    function putBack(resource: string, refused: Item, onFile: Item | undefined): void {
        if (shown(resource) === refused && onFile !== undefined) {
            show(resource, onFile);
        }
    }

    /** With nothing left on its way, the screen says again what the file holds. */
    function forgetAnswered(resource: string, item: Item, typing: Typing<Item>): void {
        if (typing.last === item && typed.get(resource) === typing) {
            typed.delete(resource);
        }
    }

    const pending = createPendingWrites<string, ItemWrite<Item>>(write);

    onOriginLeft(() => {
        typed.clear();
    });

    return {
        schedule: (resource, item, onError) => {
            const typing = typed.get(resource) ?? { onFile: shown(resource), last: item };

            typing.last = item;
            typed.set(resource, typing);
            show(resource, item);
            pending.schedule(resource, { item, typing, onError });
        },
        flush: (resource) => pending.flush(resource),
    };
}
