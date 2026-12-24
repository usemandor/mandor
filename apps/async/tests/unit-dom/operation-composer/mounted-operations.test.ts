import { beforeEach, describe, expect, it } from 'vitest';

import { mountedOperations } from '../../../src/renderer/operation-composer/mounted-operations.js';
import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';

beforeEach(() => {
    operationComposerStore.getState().reset();
});

describe('the operations the connections have mounted', () => {
    it('names the connection and the file of each, and leaves free text out', () => {
        operationComposerStore.getState().select('alpha', {
            graphql: { query: '{ a }', variables: '' },
            name: 'tick',
            resource: 'mandor://local/events/item/tick',
        });
        operationComposerStore.getState().setGraphql('beta', { query: '{ b }', variables: '' });

        expect(mountedOperations()).toEqual([
            { connectionId: 'alpha', name: 'tick', resource: 'mandor://local/events/item/tick' },
        ]);
    });
});
