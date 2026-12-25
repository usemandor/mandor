import { collectionStore } from '@mandor/collections';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { namedAsk } from '../../../src/renderer/composer/named-ask.js';
import { echo } from '../support/echo.js';

const SALUDO = { name: 'saludo', resource: 'mandor://local/events/item/saludo' };

beforeEach(() => {
    collectionStore.getState().setNodes([]);
});

describe('the question about an edit of an item (named-ask)', () => {
    it('goes by the name the item was read with when the tree does not hold it', () => {
        expect(namedAsk(SALUDO, vi.fn()).words(echo)).toEqual({
            body: 'shell:unsavedBody',
            title: 'shell:unsavedTitle saludo',
        });
    });

    it('goes by the name it was given since', () => {
        const ask = namedAsk(SALUDO, vi.fn());

        collectionStore
            .getState()
            .setNodes([
                { itemKind: 'message', kind: 'item', name: 'Bienvenida', path: 'saludo', tags: [] },
            ]);

        expect(ask.words(echo).title).toBe('shell:unsavedTitle Bienvenida');
    });

    it('answers what the save answers', async () => {
        await expect(namedAsk(SALUDO, () => Promise.resolve('kept')).save?.()).resolves.toBe(
            'kept',
        );
    });
});
