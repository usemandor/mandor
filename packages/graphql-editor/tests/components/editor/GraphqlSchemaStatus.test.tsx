import { byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { GraphqlSchemaFacts } from '../../../src/lib/graphql-schema-view.js';
import { GRAPHQL_CACHE } from '../../support/graphql-cache.js';
import { answeredFacts, drawGraphqlEditor } from '../../support/draw-graphql-editor.js';

afterEach(cleanup);

const BLOCK = { query: '{ a }', variables: '' };

/** A schema is there, so the documentation starts folded: the status is read at its foot. */
function footOf(facts: GraphqlSchemaFacts, refresh = vi.fn()) {
    drawGraphqlEditor(BLOCK, { facts, refresh });
    fireEvent.click(screen.getByRole('button', { name: 'Documentation' }));

    return within(byPart('schema-docs-foot'));
}

describe('the status of the schema, at the foot of the documentation', () => {
    it('says when the schema came and asks for it again from an icon', () => {
        const refresh = vi.fn();
        const foot = footOf(answeredFacts(GRAPHQL_CACHE), refresh);

        expect(foot.getByText(/^Schema from /)).toBeVisible();
        expect(refresh).not.toHaveBeenCalled();

        fireEvent.click(foot.getByRole('button', { name: 'Refresh schema' }));

        expect(refresh).toHaveBeenCalledOnce();
    });

    it('says the way the last ask failed, in words of the app, and keeps the schema', () => {
        const foot = footOf({ ...answeredFacts(GRAPHQL_CACHE), error: 'graphql-introspection' });

        expect(foot.getByText(/did not hand over its schema/)).toBeVisible();
        expect(screen.getByRole('searchbox', { name: 'Search the schema' })).toBeVisible();
    });

    it('names a schema of the workspace, and asks no server for it', () => {
        const foot = footOf({
            error: null,
            loading: false,
            saved: { name: 'Tienda', sdl: 'type Query { a: Int }' },
            source: 'saved',
            version: 'status:saved',
        });

        expect(foot.getByText('Schema: Tienda')).toBeVisible();
        expect(foot.queryByRole('button', { name: 'Refresh schema' })).toBeNull();
    });

    it('says it is asking again, and cannot be pressed meanwhile', () => {
        const foot = footOf({ ...answeredFacts(GRAPHQL_CACHE), loading: true });

        expect(foot.getByText('Fetching schema')).toBeVisible();
        expect(foot.getByRole('button', { name: 'Refresh schema' })).toBeDisabled();
    });
});
