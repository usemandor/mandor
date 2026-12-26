import { prettyQuery } from '@mandor/graphql';
import type { GraphqlBlock } from '@mandor/schema';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { drawGraphqlEditor } from '../../support/draw-graphql-editor.js';

afterEach(cleanup);

const TWO = 'query List { a }\nmutation Create { b }';

function editorCount(): number {
    return document.querySelectorAll('[data-part="graphql-editor"] [data-part="code-editor"]')
        .length;
}

/** The band of the variables, whatever it says beside its name once folded. */
function variablesBand(): HTMLElement {
    return screen.getByRole('button', { name: /^Variables/u });
}

/** No list of operations to pick from: the one the caret stands in runs, as in GraphiQL. */
describe('the operation of a graphql document, chosen by the caret', () => {
    it('hands the block with the operation the person put the caret in', async () => {
        const onChange = vi.fn<(block: GraphqlBlock) => void>();

        drawGraphqlEditor({ operationName: 'List', query: TWO, variables: '{}' }, { onChange });
        (await editorAt(0)).click(TWO.indexOf('b }'));

        expect(onChange).toHaveBeenLastCalledWith({
            operationName: 'Create',
            query: TWO,
            variables: '{}',
        });
    });

    it('writes nothing while the caret moves inside the operation already chosen', async () => {
        const onChange = vi.fn<(block: GraphqlBlock) => void>();

        drawGraphqlEditor({ operationName: 'List', query: TWO, variables: '{}' }, { onChange });
        (await editorAt(0)).click(3);

        expect(onChange).not.toHaveBeenCalled();
    });
});

/** GraphqlVariablesHalf: the band under the query, folded while nothing is written in it. */
describe('the variables under the query', () => {
    it('stay folded in their band while empty, and open from it into their own editor', async () => {
        drawGraphqlEditor({ query: '{ a }', variables: '' });

        expect(variablesBand()).toHaveAttribute('aria-expanded', 'false');
        await waitFor(() => {
            expect(editorCount()).toBe(1);
        });

        fireEvent.click(variablesBand());

        expect(variablesBand()).toHaveAttribute('aria-expanded', 'true');
        await waitFor(() => {
            expect(editorCount()).toBe(2);
        });
        expect(
            screen.getByRole('separator', { name: 'Resize the query and the variables' }),
        ).toBeVisible();
    });

    it('start open where values were already written', async () => {
        drawGraphqlEditor({ query: '{ a }', variables: '{ "id": 1 }' });

        expect(variablesBand()).toHaveAttribute('aria-expanded', 'true');
        await waitFor(() => {
            expect(editorCount()).toBe(2);
        });
    });

    it('say how many were written once folded, and only then', () => {
        drawGraphqlEditor({ query: '{ a }', variables: '{ "id": 1, "name": "x" }' });

        expect(variablesBand()).toHaveAccessibleName('Variables');

        fireEvent.click(variablesBand());

        expect(variablesBand()).toHaveAccessibleName('Variables (2)');
    });

    it('say no number while nothing was written', () => {
        drawGraphqlEditor({ query: '{ a }', variables: '' });

        expect(variablesBand()).toHaveAccessibleName('Variables');
    });

    it.each([
        ['an object with none', '{}'],
        ['text that is no object', '[1, 2]'],
    ])('say no number once folded over %s', (_what, variables) => {
        drawGraphqlEditor({ query: '{ a }', variables });
        fireEvent.click(variablesBand());

        expect(variablesBand()).toHaveAccessibleName('Variables');
    });

    it('fold back into their band, keeping what was written', () => {
        const onChange = vi.fn<(block: GraphqlBlock) => void>();

        drawGraphqlEditor({ query: '{ a }', variables: '{ "id": 1 }' }, { onChange });
        fireEvent.click(variablesBand());

        expect(variablesBand()).toHaveAttribute('aria-expanded', 'false');
        expect(onChange).not.toHaveBeenCalled();
    });
});

/** QueryBeautify: the button over the corner of the query, laying it out as GraphiQL does. */
describe('laying the query out, useBeautify', () => {
    function beautify(): void {
        fireEvent.click(screen.getByRole('button', { name: 'Beautify' }));
    }

    /** The formatter loads on the press: another layout asked after it ends after it. */
    async function laidOut(): Promise<void> {
        await act(() => prettyQuery('{ z }'));
    }

    it('prints the query anew, one field to a line', async () => {
        const onChange = vi.fn<(block: GraphqlBlock) => void>();

        drawGraphqlEditor({ query: '{a b{c}}', variables: '' }, { onChange });
        beautify();

        await waitFor(() => {
            expect(onChange).toHaveBeenLastCalledWith({
                query: '{\n  a\n  b {\n    c\n  }\n}',
                variables: '',
            });
        });
    });

    it('leaves a query that does not parse as its author wrote it', async () => {
        const onChange = vi.fn<(block: GraphqlBlock) => void>();

        drawGraphqlEditor({ query: '{ a', variables: '' }, { onChange });
        beautify();
        await laidOut();

        expect(onChange).not.toHaveBeenCalled();
    });

    it('writes nothing for a query already laid out', async () => {
        const onChange = vi.fn<(block: GraphqlBlock) => void>();

        drawGraphqlEditor({ query: '{\n  a\n}', variables: '' }, { onChange });
        beautify();
        await laidOut();

        expect(onChange).not.toHaveBeenCalled();
    });

    it('does not write over what was typed while the formatter loaded', async () => {
        const onChange = vi.fn<(block: GraphqlBlock) => void>();

        drawGraphqlEditor({ query: '{a}', variables: '' }, { onChange });
        const editor = await editorAt(0);

        beautify();
        editor.typeOver('{b}');
        await laidOut();

        expect(onChange).toHaveBeenLastCalledWith({ query: '{b}', variables: '' });
    });
});
