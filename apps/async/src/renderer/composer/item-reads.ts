import { itemPartsOf } from '@mandor/collections';
import type { ErrorCode } from '@mandor/ipc';
import { createLatestReadPerKey } from '@mandor/shell';

import { asyncBridge } from '../app/async-bridge.js';

/** What the window holds of the items of one kind, and how one is read off its file. */
type Screen<Item> = {
    parse: (fields: unknown) => Item | null;
    shown: (resource: string) => Item | undefined;
    show: (resource: string, item: Item) => void;
    reading: (resource: string) => boolean;
    beginRead: (resource: string) => void;
    finishRead: (resource: string, item: Item | null) => void;
    flush: (resource: string) => Promise<void>;
};

type ItemParts = NonNullable<ReturnType<typeof itemPartsOf>>;

type ItemReads = {
    load: (resource: string) => Promise<ErrorCode | null>;
    reload: (resource: string) => Promise<void>;
};

export function createItemReads<Item>(screen: Screen<Item>): ItemReads {
    /** The reads in flight, for whoever asks for an item while another one is bringing it. */
    const inFlight = new Map<string, Promise<ErrorCode | null>>();
    const turnOf = createLatestReadPerKey();

    async function read(resource: string, { path, workspaceId }: ItemParts) {
        screen.beginRead(resource);

        const result = await asyncBridge.collections.readItem({ path, workspaceId });

        if (!result.ok) {
            screen.finishRead(resource, null);

            return result.error.code;
        }

        const item = screen.parse(result.value);

        screen.finishRead(resource, item);

        return item === null ? 'fs-read' : null;
    }

    /**
     * Brings one item off disk, once. The guard is taken before the first await, so the second
     * view of the same item finds the read already in flight and waits for it. The fault is
     * answered to the first one only, so it is told once.
     */
    async function load(resource: string): Promise<ErrorCode | null> {
        const parts = itemPartsOf(resource);

        if (parts === null || screen.shown(resource) !== undefined) {
            return null;
        }

        if (screen.reading(resource)) {
            await inFlight.get(resource);

            return null;
        }

        const reading = read(resource, parts).finally(() => {
            // Leaving the origin starts the guard over: a later read may own the place by now.
            if (inFlight.get(resource) === reading) {
                inFlight.delete(resource);
            }
        });

        inFlight.set(resource, reading);

        return reading;
    }

    /**
     * Reads one item again because its file changed on disk without the window. What was typed
     * goes to main first, and what is typed while the file is read stands, so the read never
     * erases either. An item that cannot be read keeps what the window already shows: the next
     * change of the file will say more than a half-written one.
     */
    async function reload(resource: string): Promise<void> {
        const parts = itemPartsOf(resource);

        if (parts === null) {
            return;
        }

        const latest = turnOf(resource);
        const shown = screen.shown(resource);

        await screen.flush(resource);

        const result = await asyncBridge.collections.readItem({
            path: parts.path,
            workspaceId: parts.workspaceId,
        });

        if (!result.ok || !latest() || screen.shown(resource) !== shown) {
            return;
        }

        const item = screen.parse(result.value);

        if (item !== null) {
            screen.show(resource, item);
        }
    }

    return { load, reload };
}
