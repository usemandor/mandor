import { itemResource } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { createItemReads } from '../../../src/renderer/composer/item-reads.js';

const RESOURCE = itemResource('Local', 'local', 'tick');

function onDisk(name: string) {
    return success({ kind: 'message', name });
}

beforeEach(() => {
    vi.restoreAllMocks();
});

/** A window of items of no kind: what each one is stays with whoever reads it. */
function screenOf() {
    const shown = new Map<string, string>();
    const reading = new Set<string>();
    const reads = createItemReads<string>({
        // A file that says `broken` is one nothing can be read from.
        parse: (fields) => {
            const name = (fields as { name: string }).name;

            return name === 'broken' ? null : name;
        },
        shown: (resource) => shown.get(resource),
        show: (resource, item) => {
            shown.set(resource, item);
        },
        reading: (resource) => reading.has(resource),
        beginRead: (resource) => {
            reading.add(resource);
        },
        finishRead: (resource, item) => {
            reading.delete(resource);

            if (item !== null) {
                shown.set(resource, item);
            }
        },
        flush: () => Promise.resolve(),
    });

    return { reads, shown };
}

describe('the reads of the items of one kind', () => {
    it('reads once, and whoever asks meanwhile waits for that read', async () => {
        const read = vi
            .spyOn(asyncBridge.collections, 'readItem')
            .mockResolvedValue(onDisk('on disk'));
        const { reads, shown } = screenOf();
        const first = reads.load(RESOURCE);

        expect(await reads.load(RESOURCE)).toBeNull();
        expect(shown.get(RESOURCE)).toBe('on disk');
        expect(await first).toBeNull();
        expect(read).toHaveBeenCalledOnce();
    });

    it('reads again over what it shows, and keeps it when the file cannot be read', async () => {
        const read = vi
            .spyOn(asyncBridge.collections, 'readItem')
            .mockResolvedValue(onDisk('changed'));
        const { reads, shown } = screenOf();

        shown.set(RESOURCE, 'typed');
        await reads.reload(RESOURCE);

        expect(shown.get(RESOURCE)).toBe('changed');

        read.mockResolvedValue(onDisk('broken'));
        await reads.reload(RESOURCE);

        expect(shown.get(RESOURCE)).toBe('changed');
    });
});
