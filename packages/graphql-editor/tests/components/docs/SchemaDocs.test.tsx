import { preloadMarkdownRuntime } from '@mandor/ui/testing/markdown-runtime';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { GraphqlSchemaFacts } from '../../../src/lib/graphql-schema-view.js';
import { answeredFacts, drawGraphqlEditor } from '../../support/draw-graphql-editor.js';
import { graphqlCacheOf, SAGA_CACHE } from '../../support/graphql-cache.js';

beforeAll(preloadMarkdownRuntime);

afterEach(cleanup);

const SAGA: GraphqlSchemaFacts = answeredFacts(SAGA_CACHE);
const BLOCK = { query: '', variables: '' };

/** GraphqlRail: the button that opens the documentation and, lit, folds it again. */
function rail(): HTMLElement {
    return screen.getByRole('button', { name: 'Documentation' });
}

function hide(): void {
    fireEvent.click(rail());
}

function docs() {
    return within(screen.getByRole('region', { name: 'Documentation' }));
}

function openDocs(facts = SAGA): void {
    drawGraphqlEditor(BLOCK, { facts });
    fireEvent.click(rail());
}

function press(name: string): void {
    fireEvent.click(docs().getByRole('button', { name }));
}

function title(): HTMLElement {
    return docs().getByRole('heading', { level: 2 });
}

/** The page on screen, as the last step of the way back names it. */
function here(): string | null {
    const trail = docs().getByRole('list', { name: 'Documentation path' });

    return within(trail).getAllByRole('listitem').at(-1)?.textContent ?? null;
}

function searchField(): HTMLElement {
    return docs().getByRole('searchbox', { name: 'Search the schema' });
}

/** The results hang outside the documentation: they are looked for on the whole screen. */
function results() {
    return within(screen.getByRole('listbox', { name: 'Search results' }));
}

function focusSearch(): void {
    act(() => {
        searchField().focus();
    });
}

/** The search has settled on what was typed once every result it lists names that text. */
async function settled(text: string): Promise<void> {
    await waitFor(() => {
        const names = results()
            .getAllByRole('option')
            .map((option) => option.textContent.toLowerCase());

        expect(names.every((name) => name.includes(text.toLowerCase()))).toBe(true);
    });
}

/** The search is a line of editable text: typing is setting its text and telling it so. */
function type(value: string): void {
    const field = searchField();

    focusSearch();
    field.textContent = value;
    fireEvent.input(field);
}

describe('the documentation of a schema beside the editor', () => {
    /** GraphqlDocsHalf draws nothing while it is folded: the editors take the width. */
    it('starts folded where there is a schema, and opens from the button of the rail', () => {
        drawGraphqlEditor(BLOCK, { facts: SAGA });

        expect(screen.queryByRole('region', { name: 'Documentation' })).toBeNull();
        expect(rail()).toHaveAttribute('aria-pressed', 'false');

        fireEvent.click(rail());

        expect(screen.getByRole('region', { name: 'Documentation' })).toBeVisible();
        expect(rail()).toHaveAttribute('aria-pressed', 'true');
        expect(docs().queryByRole('button', { name: /hide/i })).toBeNull();
    });

    it('folds back with the same button, which stays in the rail and goes dark', () => {
        openDocs();
        hide();

        expect(screen.queryByRole('region', { name: 'Documentation' })).toBeNull();
        expect(rail()).toHaveAttribute('aria-pressed', 'false');
    });

    /** DocsRoot: the description GraphiQL gives a schema that has none, and its roots. */
    it('opens on the root types and every other type, each with its kind', () => {
        openDocs();

        const roots = within(docs().getByRole('region', { name: 'Root types' }));
        const types = within(docs().getByRole('region', { name: 'All schema types' }));

        expect(docs().getByText(/provides a root type for each kind of operation/)).toBeVisible();
        expect(roots.getByText('query')).toBeVisible();
        expect(roots.getByRole('button', { name: 'Query' })).toBeVisible();
        expect(roots.getByRole('button', { name: 'Mutation' })).toBeVisible();
        expect(types.getByRole('option', { name: 'Character' })).toHaveTextContent('interface');
        expect(types.queryByRole('option', { name: 'Query' })).toBeNull();
        expect(docs().queryByRole('list', { name: 'Documentation path' })).toBeNull();
    });

    /** TypeDocsView, DocsTitle, DocsTyped and TypeLink: a type, its kind, and `name: Type`. */
    it('opens the page of a type from the list, with what it implements and its fields', () => {
        openDocs();
        fireEvent.click(docs().getByRole('option', { name: 'Human' }));

        expect(title()).toHaveTextContent('type');
        expect(title()).toHaveTextContent('Human');
        expect(here()).toBe('Human');
        expect(
            within(docs().getByRole('region', { name: 'Implements' })).getByRole('button', {
                name: 'Character',
            }),
        ).toBeVisible();
        expect(docs().getByRole('button', { name: 'height' })).toBeVisible();
        expect(docs().getByRole('button', { name: 'Float' })).toBeVisible();
    });

    /** DocsTrailBar: every step before the last goes back to its page. */
    it('walks to a field through its type and back along the path', () => {
        openDocs();
        press('Query');
        press('hero');

        expect(here()).toBe('hero');
        expect(title()).toHaveTextContent('field');

        press('Query');

        expect(here()).toBe('Query');

        press('Root');

        expect(docs().queryByRole('list', { name: 'Documentation path' })).toBeNull();
        expect(docs().getByRole('region', { name: 'All schema types' })).toBeVisible();
    });

    /** FieldDocsView: the type it gives and its arguments, `name: Type = default`. */
    it('draws the page of a field with its type and its arguments', () => {
        openDocs();
        fireEvent.click(docs().getByRole('option', { name: 'Human' }));
        press('height');

        const args = within(docs().getByRole('region', { name: 'Arguments' }));

        expect(
            within(docs().getByRole('region', { name: 'Type' })).getByRole('button', {
                name: 'Float',
            }),
        ).toBeVisible();
        expect(args.getByText('unit')).toBeVisible();
        expect(args.getByRole('button', { name: 'Unit' })).toBeVisible();
        expect(args.getByText('= METER')).toBeVisible();
    });

    /** DocsDeprecated and DocsDeprecationNote: what is no longer to be used waits behind a button. */
    it('keeps deprecated fields, arguments and values behind a button each', () => {
        openDocs();
        press('Query');

        expect(docs().queryByRole('button', { name: 'version' })).toBeNull();

        press('Show deprecated fields');

        expect(
            within(docs().getByRole('region', { name: 'Deprecated fields' })).getByRole('button', {
                name: 'version',
            }),
        ).toBeVisible();
        expect(docs().getByText('Deprecated: Read the headers.')).toBeVisible();

        press('hero');

        expect(docs().getByText('The hero of an episode.')).toBeVisible();
        expect(docs().queryByText('era')).toBeNull();

        press('Show deprecated arguments');

        expect(docs().getByText('era')).toBeVisible();
    });

    it('lists the values of an enum, its deprecated ones on demand', () => {
        openDocs();
        fireEvent.click(docs().getByRole('option', { name: 'Episode' }));

        expect(docs().getByText('NEWHOPE')).toBeVisible();
        expect(docs().getByText('The first one.')).toBeVisible();
        expect(docs().queryByText('JEDI')).toBeNull();

        press('Show deprecated values');

        expect(docs().getByText('JEDI')).toBeVisible();
    });

    it('opens again on the page it was closed on', () => {
        openDocs();
        fireEvent.click(docs().getByRole('option', { name: 'Droid' }));
        hide();
        fireEvent.click(rail());

        expect(here()).toBe('Droid');
    });
});

describe('searching the documentation', () => {
    /** DocsSearch waits for the typing to settle (useSettled) before it walks the schema. */
    it('lists every type and field while empty, and narrows once the typing settles', async () => {
        openDocs();
        focusSearch();

        expect(results().getByRole('option', { name: 'Character' })).toBeVisible();

        type('hero');

        expect(results().getByRole('option', { name: 'Character' })).toBeVisible();

        await settled('hero');

        expect(results().getByRole('option', { name: 'Query.hero' })).toBeVisible();
        expect(results().queryByRole('option', { name: 'Character' })).toBeNull();
    });

    /** DocsSearchResults: the fields of the type on screen first, the rest apart. */
    it('lists the fields of the type on screen before the other results', async () => {
        openDocs();
        fireEvent.click(docs().getByRole('option', { name: 'Human' }));
        type('name');
        await settled('name');

        const others = within(results().getByRole('group', { name: 'Other results' }));

        expect(results().getAllByRole('option')[0]).toHaveAccessibleName('name');
        expect(others.getByRole('option', { name: 'Character.name' })).toBeVisible();
        expect(
            others.getByRole('option', { name: 'Mutation.rename(name: String!)' }),
        ).toBeVisible();
    });

    it('says when nothing matches', async () => {
        openDocs();
        type('zzz');

        expect(await screen.findByText('No results found')).toBeVisible();
    });

    /** Exact names lead: three types have a field `name`, ahead of the argument of `rename`. The
     * line the arrows reach scrolls into view while the focus stays in the field. */
    it('walks the results with the arrows and opens the one taken with Enter', async () => {
        openDocs();
        type('name');
        await settled('name');

        const [first, second] = results().getAllByRole('option');

        if (second === undefined) {
            throw new Error('the search found a single result');
        }

        const scrolled = vi.spyOn(second, 'scrollIntoView');

        expect(searchField()).toHaveAttribute('aria-activedescendant', first?.id);

        fireEvent.keyDown(searchField(), { key: 'ArrowDown' });

        expect(searchField()).toHaveAttribute('aria-activedescendant', second.id);
        expect(second).toHaveAttribute('aria-selected', 'true');
        expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' });
        expect(searchField()).toHaveFocus();

        fireEvent.keyDown(searchField(), { key: 'Enter' });

        expect(here()).toBe('name');
        expect(title()).toHaveTextContent('field');
    });

    it('closes the results with Escape and keeps the page', async () => {
        openDocs();
        type('hero');
        await settled('hero');
        fireEvent.keyDown(searchField(), { key: 'Escape' });

        expect(screen.queryByRole('listbox', { name: 'Search results' })).toBeNull();
        expect(docs().getByRole('region', { name: 'All schema types' })).toBeVisible();
    });

    it('leaves the keys of an open composition to the input method', async () => {
        openDocs();
        type('hero');
        await settled('hero');

        fireEvent.keyDown(searchField(), { isComposing: true, key: 'Enter' });
        fireEvent.keyDown(searchField(), { isComposing: true, key: 'Escape' });

        expect(docs().getByRole('region', { name: 'All schema types' })).toBeVisible();
        expect(searchField()).toHaveFocus();
        expect(results().getAllByRole('option')).not.toHaveLength(0);
    });

    it('opens a type with a press on its result', async () => {
        openDocs();
        type('Droid');
        await settled('Droid');
        fireEvent.click(results().getByRole('option', { name: 'Droid' }));

        expect(here()).toBe('Droid');
        expect(screen.queryByRole('listbox', { name: 'Search results' })).toBeNull();
    });
});

describe('the documentation of a large schema', () => {
    /** DocsTypeList draws the rows in view; the count still says how many there are. */
    it('does not draw a row for each of 5 000 types', () => {
        const sdl = Array.from({ length: 5000 }, (_, index) => `type T${String(index)} { a: Int }`);

        openDocs(answeredFacts(graphqlCacheOf(`type Query { a: Int }\n${sdl.join('\n')}`)));

        const types = within(docs().getByRole('region', { name: 'All schema types' }));

        expect(types.getAllByRole('option').length).toBeLessThan(100);
        expect(types.getByRole('option', { name: 'T0' })).toBeVisible();
        expect(types.queryByRole('option', { name: 'T4999' })).toBeNull();
    });
});
