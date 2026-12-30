import {
    GRAPHQL_REQUEST_ITEM_KIND,
    graphqlRequestItemSchema,
    REQUEST_ITEM_KIND,
    requestItemSchema,
    type SendableItem,
} from '@mandor/schema';
import type { ToastRequest } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequestMethod } from '../../../../src/renderer/features/requests/components/bar/RequestMethod.js';
import { queryNoticeStore } from '../../../../src/renderer/features/requests/lib/query-notice.js';
import { AppProviders } from '../../support/app-providers.js';

beforeEach(() => {
    // Every case is a window of its own: the notice of QUERY is owed once per window.
    queryNoticeStore.setState(queryNoticeStore.getInitialState(), true);
});

afterEach(cleanup);

function http(method: string): SendableItem {
    return {
        ...requestItemSchema.parse({ method, name: 'Pedidos' }),
        kind: REQUEST_ITEM_KIND,
    };
}

function draw(
    request: SendableItem,
    onMethod: (method: string) => void = () => undefined,
    onNotify?: (request: ToastRequest) => void,
): void {
    render(
        <AppProviders onNotify={onNotify}>
            <RequestMethod onMethod={onMethod} request={request} />
        </AppProviders>,
    );
}

/** Radix opens the menu on pointerdown of its trigger, and runs the line on click. */
function openMenu(method: string): void {
    fireEvent.pointerDown(screen.getByRole('button', { name: `Method ${method}` }), {
        button: 0,
        ctrlKey: false,
    });
}

async function pick(from: string, line: string): Promise<void> {
    openMenu(from);
    fireEvent.click(await screen.findByRole('menuitem', { name: line }));
}

async function typeMethod(from: string, typed: string): Promise<void> {
    await pick(from, 'Other method');

    const field = await screen.findByRole('textbox', { name: 'Custom method' });

    field.textContent = typed;
    fireEvent.input(field);
    fireEvent.keyDown(field, { key: 'Enter' });
}

describe('the method of a request', () => {
    it('names the method of a request of HTTP', () => {
        draw(http('GET'));

        expect(screen.getByRole('button', { name: 'Method GET' })).toBeVisible();
    });

    it('writes the method the picker chose', async () => {
        const onMethod = vi.fn();

        draw(http('GET'), onMethod);

        // Radix opens the menu on pointerdown of its trigger, and runs the line on click.
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Method GET' }), {
            button: 0,
            ctrlKey: false,
        });
        fireEvent.click(await screen.findByRole('menuitem', { name: 'POST' }));

        expect(onMethod).toHaveBeenCalledWith('POST');
    });

    it('a method the picker does not list keeps its place in the list', () => {
        draw(http('BREW'));

        expect(screen.getByRole('button', { name: 'Method BREW' })).toHaveTextContent('BREW');
    });

    /** A GraphQL operation always leaves as a POST: there is nothing to choose. */
    it('offers no method to a GraphQL request', () => {
        draw({
            ...graphqlRequestItemSchema.parse({ name: 'Pedidos' }),
            kind: GRAPHQL_REQUEST_ITEM_KIND,
        });

        expect(screen.queryByRole('button', { name: /^Method/ })).toBeNull();
    });
});

describe('the notice that QUERY is a new method', () => {
    it('lists QUERY among the methods and says what it is when it is chosen', async () => {
        const onMethod = vi.fn();
        const onNotify = vi.fn();

        draw(http('GET'), onMethod, onNotify);
        await pick('GET', 'QUERY');

        expect(onMethod).toHaveBeenCalledWith('QUERY');
        expect(onNotify).toHaveBeenCalledOnce();
        expect(onNotify).toHaveBeenCalledWith({
            detail: expect.stringContaining('RFC 10008') as unknown,
            key: 'method-query',
            title: 'QUERY is a new method',
            tone: 'info',
        });
        expect(await screen.findByText('QUERY is a new method')).toBeVisible();
    });

    it('says it too when QUERY is typed where the method stands', async () => {
        const onMethod = vi.fn();
        const onNotify = vi.fn();

        draw(http('GET'), onMethod, onNotify);
        await typeMethod('GET', 'query');

        expect(onMethod).toHaveBeenCalledWith('QUERY');
        expect(onNotify).toHaveBeenCalledOnce();
    });

    it('stays quiet when a request that already is a QUERY is opened', () => {
        const onNotify = vi.fn();

        draw(http('QUERY'), undefined, onNotify);

        expect(onNotify).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: 'Method QUERY' })).toBeVisible();
    });

    it('stays quiet when QUERY is chosen over a QUERY', async () => {
        const onMethod = vi.fn();
        const onNotify = vi.fn();

        draw(http('QUERY'), onMethod, onNotify);
        await pick('QUERY', 'QUERY');

        expect(onMethod).toHaveBeenCalledWith('QUERY');
        expect(onNotify).not.toHaveBeenCalled();
    });

    it('stays quiet for any other method', async () => {
        const onNotify = vi.fn();

        draw(http('GET'), undefined, onNotify);
        await pick('GET', 'POST');

        expect(onNotify).not.toHaveBeenCalled();
    });

    it('tells it once per window: another tab choosing QUERY does not repeat it', async () => {
        const onNotify = vi.fn();

        draw(http('GET'), undefined, onNotify);
        await pick('GET', 'QUERY');
        cleanup();
        draw(http('GET'), undefined, onNotify);
        await pick('GET', 'QUERY');

        expect(onNotify).toHaveBeenCalledOnce();
    });

    it('never stacks two: asked twice, the same key leaves one on the screen', async () => {
        draw(http('GET'));
        await pick('GET', 'QUERY');
        queryNoticeStore.setState(queryNoticeStore.getInitialState(), true);
        await pick('GET', 'QUERY');

        expect(await screen.findAllByText('QUERY is a new method')).toHaveLength(1);
    });

    it('does not hold the request back: the choice reaches it with or without the notice', async () => {
        const onMethod = vi.fn();

        draw(http('GET'), onMethod);
        await pick('GET', 'QUERY');
        await pick('GET', 'QUERY');

        expect(onMethod).toHaveBeenCalledTimes(2);
    });
});
