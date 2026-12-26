import { beforeEach, describe, expect, it } from 'vitest';

import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';
import { operationComposerUnsaved } from '../../../src/renderer/operation-composer/operation-composer-unsaved.js';
import { markComposerSaved } from '../support/mark-composer-saved.js';

const BLOCK = { query: '{ a }', variables: '' };

beforeEach(() => {
    operationComposerStore.getState().reset();
});

describe('what closing a connection would lose (operation-composer-unsaved)', () => {
    it('is an edit of a collection operation that no save put back', () => {
        operationComposerStore.getState().select('alpha', {
            graphql: BLOCK,
            name: 'Tick',
            resource: 'mandor://demo/events/item/operation/tick',
        });

        expect(operationComposerUnsaved('alpha')).toBe(false);

        operationComposerStore.getState().setGraphql('alpha', { ...BLOCK, query: '{ b }' });

        expect(operationComposerUnsaved('alpha')).toBe(true);

        markComposerSaved(operationComposerStore, 'alpha');

        expect(operationComposerUnsaved('alpha')).toBe(false);
    });

    it('is what was written in the connection, unless it is nothing but blanks', () => {
        operationComposerStore.getState().setGraphql('alpha', BLOCK);

        expect(operationComposerUnsaved('alpha')).toBe(true);

        operationComposerStore.getState().setGraphql('alpha', { query: '  ', variables: '' });

        expect(operationComposerUnsaved('alpha')).toBe(false);
        expect(operationComposerUnsaved('nadie')).toBe(false);
    });
});
