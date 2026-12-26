import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RequestBar } from '../../../../src/renderer/features/requests/components/bar/RequestBar.js';
import { GRAPHQL_RUN_NAME, lazyLoaded } from '../../support/lazy-loaded.js';

afterEach(cleanup);

function draw(ui: React.ReactElement): void {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>{ui}</TooltipProvider>
        </MessagesProvider>,
    );
}

function sendBar(overrides: Partial<React.ComponentProps<typeof RequestBar>> = {}) {
    return (
        <RequestBar
            environment={undefined}
            onCancel={() => undefined}
            onPasteText={() => false}
            onSend={() => undefined}
            onUndo={() => false}
            onUrl={() => undefined}
            onVariablesChange={() => undefined}
            resource="mandor://demo/orders/request/list"
            sending={false}
            url="http://localhost/pedidos"
            {...overrides}
        />
    );
}

describe('the bar of the request', () => {
    /** The verb beside the address stands as tall as it: one line, read as one. */
    it('sends from a button as tall as the address', () => {
        draw(sendBar());

        expect(screen.getByRole('button', { name: 'Send' })).toHaveClass('h-address');
    });

    /** What is done with the request as a whole lives on the row of its trail, not here. */
    it('holds nothing at the end of the address', () => {
        draw(sendBar());

        expect(screen.queryByRole('button', { name: 'Code' })).toBeNull();
    });

    it('takes the destination in one field', () => {
        draw(sendBar({ url: '{{baseUrl}}/pedidos' }));

        expect(screen.getByRole('textbox', { name: 'URL' })).toHaveTextContent(
            '{{baseUrl}}/pedidos',
        );
    });

    it('is not a form: a name nobody defined does not paint the address as invalid', () => {
        draw(sendBar({ url: '{{nobody}}' }));

        expect(screen.getByRole('textbox', { name: 'URL' })).toBeValid();
        expect(document.querySelector('[data-part="address-bar"]')).not.toHaveClass(
            'border-border-error',
        );
    });
});

/** GraphqlRunName beside the send: a GraphQL request says which of its operations goes out. */
describe('the operation the send of the bar runs', () => {
    const TWO = {
        operationName: 'Create',
        query: 'query List { a }\nmutation Create { b }',
        variables: '',
    };

    it('is named beside the send, and the send stays as ready as ever', async () => {
        draw(sendBar({ operation: TWO }));
        await lazyLoaded(GRAPHQL_RUN_NAME);

        expect(await screen.findByRole('note', { name: 'Runs Create' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
    });

    it('is the one the request holds as chosen, not the last of the document', async () => {
        draw(sendBar({ operation: { ...TWO, operationName: 'List' } }));
        await lazyLoaded(GRAPHQL_RUN_NAME);

        expect(await screen.findByRole('note', { name: 'Runs List' })).toBeVisible();
    });

    it('is not named in a request that holds no operation', () => {
        draw(sendBar());

        expect(screen.queryByRole('note')).toBeNull();
    });
});

describe('the send of the bar', () => {
    it('sends what the bar holds when the button is pressed', () => {
        const onSend = vi.fn();

        draw(sendBar({ onSend }));
        fireEvent.click(screen.getByRole('button', { name: 'Send' }));

        expect(onSend).toHaveBeenCalledTimes(1);
    });

    it('offers to abort in place of sending while the answer is on its way', () => {
        const onCancel = vi.fn();

        draw(sendBar({ onCancel, sending: true }));

        expect(screen.queryByRole('button', { name: 'Send' })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Abort' }));

        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('sends with a name nobody defined: the button never waits for the variables', () => {
        const onSend = vi.fn();

        draw(sendBar({ onSend, url: '{{token}}/{{host}}' }));

        const button = screen.getByRole('button', { name: 'Send' });

        expect(button).toBeEnabled();

        fireEvent.click(button);

        expect(onSend).toHaveBeenCalledTimes(1);
    });
});
