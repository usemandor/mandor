import { success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { operationAsk } from '../../../src/renderer/operation-composer/operation-ask.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';
import { echo } from '../support/echo.js';

const BLOCK = { query: '{ a }', variables: '' };

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');
const writeItem = vi.spyOn(asyncBridge.collections, 'writeItem');

beforeEach(() => {
    operationComposerStore.getState().reset();
    readItem.mockResolvedValue(success({ graphql: BLOCK, kind: 'operation', name: 'tick' }));
    writeItem.mockReset().mockResolvedValue(success({}));
});

describe('what is asked before the operation a connection holds goes (operation-ask)', () => {
    it('is nothing while there is nothing to lose', () => {
        expect(operationAsk('alpha')).toBeNull();

        operationComposerStore.getState().setGraphql('alpha', { query: ' ', variables: '' });

        expect(operationAsk('alpha')).toBeNull();
    });

    it('only offers to discard what was written in the connection: no file waits for it', () => {
        operationComposerStore.getState().setGraphql('alpha', BLOCK);

        const ask = operationAsk('alpha');

        expect(ask?.save).toBeUndefined();
        expect(ask?.words(echo)).toEqual({
            body: 'connections:discardOperationBody',
            discard: 'connections:discardOperation',
            title: 'connections:discardOperationTitle',
        });
    });

    it('names the operation that was edited, and saving puts it back in its file', async () => {
        operationComposerStore.getState().select('alpha', {
            graphql: BLOCK,
            name: 'tick',
            resource: 'mandor://local/events/item/tick',
        });
        operationComposerStore.getState().setGraphql('alpha', { ...BLOCK, query: '{ b }' });

        const ask = operationAsk('alpha');

        expect(ask?.words(echo).title).toBe('shell:unsavedTitle tick');
        await expect(ask?.save?.()).resolves.toBeNull();
        expect(writeItem).toHaveBeenCalledWith({
            fields: { graphql: { query: '{ b }', variables: '' }, kind: 'operation', name: 'tick' },
            path: 'tick',
            workspaceId: 'events',
        });
        expect(operationAsk('alpha')).toBeNull();
    });
});
