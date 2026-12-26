import { failure, success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';
import { saveOperationInComposer } from '../../../src/renderer/operation-composer/save-operation-in-composer.js';

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');
const writeItem = vi.spyOn(asyncBridge.collections, 'writeItem');

const RESOURCE = 'mandor://local/events/item/operation/tick';
const BLOCK = { query: 'subscription Tick { tick }', variables: '' };

function compose(): void {
    operationComposerStore
        .getState()
        .select('alpha', { graphql: BLOCK, name: 'tick', resource: RESOURCE });
}

beforeEach(() => {
    operationComposerStore.getState().reset();
    readItem.mockReset();
    writeItem.mockReset();
    readItem.mockResolvedValue(
        success({
            description: 'Cada segundo',
            graphql: { query: 'viejo', variables: '' },
            kind: 'operation',
            name: 'tick',
        }),
    );
    writeItem.mockResolvedValue(success({}));
});

describe('saving the operation in the composer', () => {
    it('writes the query into the file it came from, keeps the rest, and comes out clean', async () => {
        compose();
        operationComposerStore
            .getState()
            .setGraphql('alpha', { ...BLOCK, variables: '{ "every": 1 }' });

        expect(await saveOperationInComposer('alpha')).toBeNull();

        expect(writeItem).toHaveBeenCalledWith({
            fields: {
                description: 'Cada segundo',
                graphql: { ...BLOCK, variables: '{ "every": 1 }' },
                kind: 'operation',
                name: 'tick',
            },
            path: 'operation/tick',
            workspaceId: 'events',
        });
        expect(operationComposerStore.getState().byConnection['alpha']?.dirty).toBe(false);
    });

    it('keeps unsaved what was typed while the write was on its way', async () => {
        compose();
        operationComposerStore.getState().setGraphql('alpha', { ...BLOCK, query: '{ b }' });
        writeItem.mockImplementationOnce(() => {
            operationComposerStore.getState().setGraphql('alpha', { ...BLOCK, query: '{ b c }' });

            return Promise.resolve(success({}));
        });

        expect(await saveOperationInComposer('alpha')).toBeNull();
        expect(operationComposerStore.getState().byConnection['alpha']).toMatchObject({
            dirty: true,
            graphql: { query: '{ b c }' },
        });
    });

    it('does not write when the composer holds free text, or when nothing was typed', async () => {
        operationComposerStore.getState().setGraphql('beta', BLOCK);
        compose();

        expect(await saveOperationInComposer('beta')).toBeNull();
        expect(await saveOperationInComposer('alpha')).toBeNull();
        expect(await saveOperationInComposer('nadie')).toBeNull();
        expect(writeItem).not.toHaveBeenCalled();
    });

    it('answers the code of a refusal and stays dirty', async () => {
        compose();
        operationComposerStore.getState().setGraphql('alpha', { ...BLOCK, query: '{ b }' });
        writeItem.mockResolvedValue(failure('fs-write', 'disk'));

        expect(await saveOperationInComposer('alpha')).toBe('fs-write');
        expect(operationComposerStore.getState().byConnection['alpha']?.dirty).toBe(true);

        readItem.mockResolvedValue(failure('fs-read', 'gone'));

        expect(await saveOperationInComposer('alpha')).toBe('fs-read');
    });
});
