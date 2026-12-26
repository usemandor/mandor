import { beforeEach, describe, expect, it } from 'vitest';

import { operationComposerStore } from '../../../src/renderer/operation-composer/operation-composer-store.js';
import { markComposerSaved } from '../support/mark-composer-saved.js';

const BLOCK = { query: 'subscription S { tick }', variables: '{}' };

beforeEach(() => {
    operationComposerStore.getState().reset();
});

describe('the operation composer store', () => {
    it('holds one operation per connection, clean when it arrives', () => {
        operationComposerStore.getState().select('alpha', {
            graphql: BLOCK,
            name: 'Tick',
            resource: 'mandor://local/events/item/operation/tick',
        });

        expect(operationComposerStore.getState().byConnection['alpha']).toEqual({
            dirty: false,
            graphql: BLOCK,
            name: 'Tick',
            resource: 'mandor://local/events/item/operation/tick',
        });
    });

    it('starts free text from an empty query, dirty as soon as something is typed', () => {
        operationComposerStore.getState().setGraphql('alpha', { query: '{ a }', variables: '' });

        expect(operationComposerStore.getState().byConnection['alpha']).toEqual({
            dirty: true,
            graphql: { query: '{ a }', variables: '' },
            name: '',
            resource: '',
        });
    });

    /** The editor echoes what it is given: that is no edit, and must not open a draft or dirty a file. */
    it('takes what the composer already holds as no edit', () => {
        operationComposerStore.getState().setGraphql('alpha', { query: '', variables: '' });

        expect(operationComposerStore.getState().byConnection['alpha']).toBeUndefined();

        operationComposerStore.getState().select('alpha', {
            graphql: BLOCK,
            name: 'Tick',
            resource: 'mandor://local/events/item/operation/tick',
        });
        operationComposerStore.getState().setGraphql('alpha', { ...BLOCK });

        expect(operationComposerStore.getState().byConnection['alpha']?.dirty).toBe(false);
    });

    it('comes out clean after a save, and empty after a clear', () => {
        operationComposerStore.getState().select('alpha', {
            graphql: BLOCK,
            name: 'Tick',
            resource: 'mandor://local/events/item/operation/tick',
        });
        operationComposerStore.getState().setGraphql('alpha', { ...BLOCK, variables: '{"a":1}' });
        markComposerSaved(operationComposerStore, 'alpha');

        expect(operationComposerStore.getState().byConnection['alpha']?.dirty).toBe(false);

        operationComposerStore.getState().clear('alpha');

        expect(operationComposerStore.getState().byConnection['alpha']).toBeUndefined();
    });

    it('follows a file that was renamed, and leaves free text alone', () => {
        operationComposerStore.getState().select('alpha', {
            graphql: BLOCK,
            name: 'Tick',
            resource: 'mandor://local/events/item/operation/tick',
        });
        operationComposerStore.getState().setGraphql('beta', BLOCK);
        operationComposerStore
            .getState()
            .moveOperation(
                'mandor://local/events/item/operation/tick',
                'mandor://local/events/item/operation/tock',
            );

        expect(operationComposerStore.getState().byConnection['alpha']?.resource).toBe(
            'mandor://local/events/item/operation/tock',
        );
        expect(operationComposerStore.getState().byConnection['beta']?.resource).toBe('');
    });

    it('puts back a draft with its dirty flag', () => {
        operationComposerStore.getState().restore('alpha', {
            dirty: true,
            graphql: BLOCK,
            name: 'Tick',
            resource: 'mandor://local/events/item/operation/tick',
        });

        expect(operationComposerStore.getState().byConnection['alpha']?.dirty).toBe(true);
    });
});
