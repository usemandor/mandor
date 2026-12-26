import { EditorRailRule } from '@mandor/ui';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { answeredFacts, drawGraphqlEditor } from '../../support/draw-graphql-editor.js';
import { SAGA_CACHE } from '../../support/graphql-cache.js';

afterEach(cleanup);

/** GraphqlRail: the buttons beside the query, in the rail every editor has. */
describe('the buttons beside the query', () => {
    it('stand in the rail of the editor, with the way to lay the query out', () => {
        drawGraphqlEditor({ query: '{ a }', variables: '' });

        const rail = screen.getByRole('toolbar', { name: 'Editor actions' });

        expect(
            within(rail)
                .getAllByRole('button')
                .map((button) => button.getAttribute('aria-label')),
        ).toEqual(['Beautify', 'Documentation']);
    });

    /** With a schema at hand the documentation starts folded; without one it waits open. */
    it('lights the documentation button while the documentation is open', () => {
        drawGraphqlEditor({ query: '{ a }', variables: '' }, { facts: answeredFacts(SAGA_CACHE) });

        const button = screen.getByRole('button', { name: 'Documentation' });

        expect(button).toHaveAttribute('aria-pressed', 'false');

        fireEvent.click(button);

        expect(button).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('region', { name: 'Documentation' })).toBeVisible();
    });

    it('put what the owner writes first, then the line, then the tool of every operation', () => {
        const onSend = vi.fn();

        drawGraphqlEditor(
            { query: '{ a }', variables: '' },
            {
                lead: (
                    <>
                        <button onClick={onSend} type="button">
                            Send it
                        </button>
                        <EditorRailRule />
                    </>
                ),
            },
        );

        const rail = screen.getByRole('toolbar', { name: 'Editor actions' });

        const [first, beautify, docs] = within(rail).getAllByRole('button');

        expect(first).toHaveTextContent('Send it');
        expect(beautify).toHaveAccessibleName('Beautify');
        expect(docs).toHaveAccessibleName('Documentation');
        expect(first?.nextElementSibling).toHaveAttribute('data-part', 'editor-rail-rule');

        fireEvent.click(within(rail).getByRole('button', { name: 'Send it' }));

        expect(onSend).toHaveBeenCalledOnce();
    });

    it('turns the way to lay the query out off while there is no query', () => {
        drawGraphqlEditor({ query: ' \n', variables: '' });

        expect(screen.getByRole('button', { name: 'Beautify' })).toHaveAttribute(
            'aria-disabled',
            'true',
        );
    });
});
