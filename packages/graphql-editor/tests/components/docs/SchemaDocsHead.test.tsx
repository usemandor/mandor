import { byPart } from '@mandor/ui/testing';
import { preloadMarkdownRuntime } from '@mandor/ui/testing/markdown-runtime';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { answeredFacts, drawGraphqlEditor } from '../../support/draw-graphql-editor.js';
import { SAGA_CACHE } from '../../support/graphql-cache.js';

beforeAll(preloadMarkdownRuntime);

afterEach(cleanup);

function openDocs(): void {
    drawGraphqlEditor({ query: '', variables: '' }, { facts: answeredFacts(SAGA_CACHE) });
    fireEvent.click(screen.getByRole('button', { name: 'Documentation' }));
}

function docs() {
    return within(screen.getByRole('region', { name: 'Documentation' }));
}

/** SchemaDocsHead: the name or the way back, and the search written inside it. */
describe('the top of the documentation', () => {
    /** The name and the search are one block that wraps: a line each only where one is too short. */
    it('holds the search beside the name, and hangs the results outside the panel', () => {
        openDocs();

        const field = docs().getByRole('searchbox', { name: 'Search the schema' });

        act(() => {
            field.focus();
        });

        const head = byPart('schema-docs-head');
        const list = screen.getByRole('listbox', { name: 'Search results' });

        expect(head).toHaveTextContent('Documentation');
        expect(head).toContainElement(field);
        expect(screen.getByRole('region', { name: 'Documentation' })).not.toContainElement(list);
        expect(field).toHaveAttribute('aria-controls', list.id);
        expect(field).toHaveFocus();
    });

    it('leaves the whole line to the way back on the page of a field', () => {
        openDocs();
        fireEvent.click(docs().getByRole('option', { name: 'Human' }));
        fireEvent.click(docs().getByRole('button', { name: 'name' }));

        const head = within(byPart('schema-docs-head'));

        expect(head.queryByRole('searchbox')).toBeNull();
        expect(head.getByRole('list', { name: 'Documentation path' })).toBeVisible();
    });
});
