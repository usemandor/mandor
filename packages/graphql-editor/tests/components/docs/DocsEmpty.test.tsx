import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { GraphqlSchemaFacts } from '../../../src/lib/graphql-schema-view.js';
import { drawGraphqlEditor, NO_FACTS } from '../../support/draw-graphql-editor.js';

afterEach(cleanup);

const BLOCK = { query: '', variables: '' };

function docs() {
    return within(screen.getByRole('region', { name: 'Documentation' }));
}

/** Still undecided while the schema is read, so it waits folded: the person opens it. */
function openDocs(facts: GraphqlSchemaFacts): void {
    drawGraphqlEditor(BLOCK, { facts });
    fireEvent.click(screen.getByRole('button', { name: 'Documentation' }));
}

/** DocsEmpty: Postman's explorer waits for a schema the same way, with the ways to one. */
describe('the documentation while there is no schema to read', () => {
    it('starts open where there is no schema, and asks the server only when pressed', () => {
        const refresh = vi.fn();

        drawGraphqlEditor(BLOCK, { refresh });

        expect(docs().getByText('Explore the schema')).toBeVisible();
        expect(docs().queryByRole('searchbox')).toBeNull();
        // Nothing to name or search yet: the whole height is the way to a schema.
        expect(docs().queryByText('Documentation')).toBeNull();
        expect(refresh).not.toHaveBeenCalled();

        fireEvent.click(docs().getByRole('button', { name: 'Fetch schema' }));

        expect(refresh).toHaveBeenCalledOnce();
    });

    it('says while it waits why the server gave no schema, in words of the app', () => {
        drawGraphqlEditor(BLOCK, { facts: { ...NO_FACTS, error: 'graphql-introspection' } });

        expect(docs().getByText(/did not hand over its schema/)).toBeVisible();
        expect(docs().getByRole('button', { name: 'Fetch schema' })).toBeVisible();
    });

    it('says it is fetching, and cannot be asked again meanwhile', () => {
        openDocs({ ...NO_FACTS, loading: true });

        expect(docs().getByText('Fetching schema…')).toBeVisible();
        expect(docs().getByRole('button', { name: 'Fetch schema' })).toBeDisabled();
    });

    it('asks no server for a schema of the workspace that cannot be read', () => {
        drawGraphqlEditor(BLOCK, {
            facts: {
                error: 'graphql-schema-missing',
                loading: false,
                saved: null,
                source: 'saved',
                version: 'docs:missing',
            },
        });

        expect(docs().getByText('Explore the schema')).toBeVisible();
        expect(docs().queryByRole('button', { name: 'Fetch schema' })).toBeNull();
    });
});
