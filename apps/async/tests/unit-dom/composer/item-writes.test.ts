import { itemResource } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import { createMessageItem } from '@mandor/schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { createItemWrites } from '../../../src/renderer/composer/item-writes.js';

type Item = { name: string; text: string };

const RESOURCE = itemResource('Local', 'local', 'greeting');
const held = new Map<string, Item>();
const writes = createItemWrites<Item>({
    shown: (resource) => held.get(resource),
    show: (resource, item) => {
        held.set(resource, item);
    },
    fieldsOf: ({ text }, name) => ({
        ...createMessageItem({ name, payload: text }),
        kind: 'message',
    }),
});

function typed(text: string): Item {
    return { name: 'greeting', text };
}

/** Each write waits until the test answers it, in the order they left. */
function answeredByHand() {
    const answers: ((taken: boolean) => void)[] = [];

    vi.spyOn(asyncBridge.collections, 'writeItem').mockImplementation(
        () =>
            new Promise((resolve) => {
                answers.push((taken) => {
                    resolve(taken ? success({}) : failure('fs-write', 'no'));
                });
            }),
    );

    return answers;
}

function sent(text: string): Promise<void> {
    writes.schedule(RESOURCE, typed(text), vi.fn());

    return writes.flush(RESOURCE);
}

beforeEach(() => {
    vi.restoreAllMocks();
    held.set(RESOURCE, typed('file'));
});

describe('the writes of an edited item', () => {
    it('goes back to the file when two writes on their way are both refused', async () => {
        const answers = answeredByHand();
        const first = sent('one');
        const second = sent('two');

        answers[0]?.(false);
        await first;

        expect(held.get(RESOURCE)).toEqual(typed('two'));

        answers[1]?.(false);
        await second;

        expect(held.get(RESOURCE)).toEqual(typed('file'));
    });

    it('goes back to the last write the file took', async () => {
        const answers = answeredByHand();
        const first = sent('one');
        const second = sent('two');

        answers[0]?.(true);
        await first;
        answers[1]?.(false);
        await second;

        expect(held.get(RESOURCE)).toEqual(typed('one'));
    });

    it('writes under the name of the file of the item', async () => {
        const write = vi.spyOn(asyncBridge.collections, 'writeItem').mockResolvedValue(success({}));

        await sent('one');

        expect(write.mock.calls[0]?.[0]).toMatchObject({
            fields: { name: 'greeting', payload: 'one' },
            path: 'greeting',
            workspaceId: 'local',
        });
    });
});
