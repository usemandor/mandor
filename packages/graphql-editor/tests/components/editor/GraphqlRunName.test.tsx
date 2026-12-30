import { MessagesProvider } from '@mandor/i18n';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { GraphqlRunName } from '../../../src/components/editor/GraphqlRunName.js';

afterEach(cleanup);

const TWO = 'query List { a }\nmutation Create { b }';

const OWNER = 'mandor://demo/orders/request/list';

function draw(query: string, operationName?: string, language: 'en' | 'es' = 'en') {
    const element = (name?: string, text = query, owner = OWNER) => (
        <MessagesProvider preferences={{ language }}>
            <GraphqlRunName operationName={name} owner={owner} query={text} />
        </MessagesProvider>
    );
    const view = render(element(operationName));

    return {
        again: (name?: string, text?: string, owner?: string) => {
            view.rerender(element(name, text, owner));
        },
    };
}

function shown(): Element | null {
    return document.querySelector('[data-part="graphql-run-name"]');
}

/** GraphqlRunName: which operation of the document the send runs, said beside the send. */
describe('the name of the operation that runs', () => {
    it('says nothing while the document holds a single operation', () => {
        draw('query List { a }', 'List');

        expect(document.querySelector('[data-part="graphql-run-name"]')).toBeNull();
    });

    it('says the one the caret chose when the document holds several', () => {
        draw(TWO, 'Create');

        expect(screen.getByRole('note', { name: 'Runs Create' })).toHaveTextContent(/^Create$/u);
    });

    it('says the first named one while the caret has chosen none, as the send does', () => {
        draw(`mutation { b }\nquery List { a }`);

        expect(screen.getByRole('note', { name: 'Runs List' })).toBeVisible();
    });

    it('follows the caret from one operation to the other', () => {
        const { again } = draw(TWO, 'List');

        expect(screen.getByRole('note', { name: 'Runs List' })).toBeVisible();

        again('Create');

        expect(screen.getByRole('note', { name: 'Runs Create' })).toBeVisible();
    });

    /** A long document parsed at every key lags the typing: it is read once it stops changing. */
    it('reads the document again once it stops changing, and another document at once', async () => {
        const { again } = draw(TWO, 'List');

        again('List', 'query List { a }');

        expect(screen.getByRole('note', { name: 'Runs List' })).toBeVisible();
        await waitFor(() => {
            expect(shown()).toBeNull();
        });

        again('Create', TWO, 'mandor://demo/orders/request/create');

        expect(screen.getByRole('note', { name: 'Runs Create' })).toBeVisible();
    });

    it('counts the operations and not the fragments of the document', () => {
        draw('query List { ...F }\nfragment F on Query { a }', 'List');

        expect(document.querySelector('[data-part="graphql-run-name"]')).toBeNull();
    });

    it('says the run has no name where the operations have none to tell them apart', () => {
        draw('{ a }\n{ b }');

        expect(screen.getByRole('note', { name: 'Runs anonymous' })).toHaveTextContent(
            /^anonymous$/u,
        );
    });

    it('says nothing of a document that does not parse', () => {
        draw('query List { a } mutation Create {', 'Create');

        expect(document.querySelector('[data-part="graphql-run-name"]')).toBeNull();
    });

    it('speaks the language of the window', () => {
        draw(TWO, 'Create', 'es');

        expect(screen.getByRole('note', { name: 'Ejecuta Create' })).toBeVisible();
    });
});
