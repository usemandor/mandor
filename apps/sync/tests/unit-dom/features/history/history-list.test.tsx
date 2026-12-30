import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HistoryList } from '../../../../src/renderer/features/history/components/list/HistoryList.js';
import { HistoryDayRow } from '../../../../src/renderer/features/history/components/row/HistoryDayRow.js';
import { HistoryRow } from '../../../../src/renderer/features/history/components/row/HistoryRow.js';
import { historyStore } from '../../../../src/renderer/features/history/history-store.js';
import { selectHistoryFor } from '../../../../src/renderer/features/history/select-history-for.js';
import { AppProviders } from '../../support/app-providers.js';
import { ID_A, ID_B, ID_C, summaryOf } from '../../support/history-fixture.js';

const WS = 'demo';

beforeEach(() => {
    historyStore.getState().reset();
});

afterEach(() => {
    cleanup();
    historyStore.getState().reset();
});

function draw(): void {
    render(<HistoryList workspaceId={WS} />, { wrapper: AppProviders });
}

function row(path: string): HTMLElement {
    return screen.getByRole('option', { name: path });
}

function history() {
    return selectHistoryFor(WS)(historyStore.getState());
}

/** `HistoryRows`, narrowed by `useHistoryNarrowing`. */
describe('the list of the history', () => {
    it('says nothing about being empty until the disk has answered', () => {
        draw();

        expect(screen.queryByText('Nothing sent yet')).toBeNull();
        expect(screen.getByRole('region', { name: 'History' })).toBeVisible();
        expect(screen.queryByRole('heading')).toBeNull();
    });

    it('says nothing was sent once the disk answered with no rows', () => {
        historyStore.getState().setSummaries(WS, []);

        draw();

        expect(screen.getByText('Nothing sent yet')).toBeVisible();
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('draws a 200 that carried graphql errors as the failure it was', () => {
        historyStore.getState().setSummaries(WS, [
            summaryOf(ID_A, {
                outcome: {
                    bodyBytes: 40,
                    graphqlErrors: 2,
                    kind: 'response',
                    status: 200,
                    totalMs: 9,
                },
            }),
            summaryOf(ID_B),
        ]);

        draw();

        const outcomes = document.querySelectorAll('[data-part="history-outcome"]');

        expect(outcomes[0]).toHaveAttribute('data-fault', 'true');
        expect(outcomes[1]).toHaveAttribute('data-fault', 'false');
    });

    it('lists each send in one line: the path and its query, how it ended and when', () => {
        historyStore.getState().setSummaries(WS, [
            summaryOf(ID_A, { url: 'http://localhost/a?limit=2' }),
            summaryOf(ID_B, {
                outcome: { code: 'request-timeout', kind: 'failure' },
                url: 'http://localhost/b',
            }),
        ]);

        draw();

        expect(screen.getByRole('listbox', { name: 'Sends' })).toBeVisible();
        expect(row('/a?limit=2')).toHaveTextContent('200');
        expect(row('/b')).toHaveTextContent('Error');
        expect(screen.queryByText(/localhost|120 ms|40 B/u)).toBeNull();
    });

    it('says the host, the time and the weight in the tooltip of the path', async () => {
        historyStore
            .getState()
            .setSummaries(WS, [summaryOf(ID_A, { url: 'https://api.example.com/orders' })]);
        draw();

        fireEvent.pointerEnter(screen.getByText('/orders'));
        fireEvent.focus(screen.getByText('/orders'));

        const tooltip = await screen.findByRole('tooltip');

        expect(tooltip).toHaveTextContent('api.example.com');
        expect(tooltip).toHaveTextContent('120 ms');
        expect(tooltip).toHaveTextContent('40 B');
    });

    it('marks a GraphQL send with the glyph of GraphQL and names its operation beside it', () => {
        historyStore.getState().setSummaries(WS, [
            summaryOf(ID_A, {
                graphql: { operationName: 'Hero' },
                method: 'POST',
                url: 'http://localhost/graphql',
            }),
            summaryOf(ID_B, { graphql: {}, method: 'POST', url: 'http://localhost/anonymous' }),
            summaryOf(ID_C, { method: 'POST', url: 'http://localhost/orders' }),
        ]);

        draw();

        // The glyph stands where the verb would; only the send of HTTP says POST.
        expect(screen.getAllByText('GQL')).toHaveLength(2);
        expect(screen.getAllByText('POST')).toHaveLength(1);
        expect(screen.getByText('Hero')).toBeVisible();
        expect(document.querySelectorAll('[data-part="history-operation"]')).toHaveLength(1);
    });

    it('heads each day the sends left in', () => {
        historyStore
            .getState()
            .setSummaries(WS, [
                summaryOf(ID_A, { sentAt: '2025-09-02T12:00:00.000Z' }),
                summaryOf(ID_B, { sentAt: '2025-09-01T12:00:00.000Z' }),
            ]);

        draw();

        expect(screen.getByText('September 2, 2025')).toBeVisible();
        expect(screen.getByText('September 1, 2025')).toBeVisible();
        expect(screen.getAllByRole('option')).toHaveLength(2);
    });

    it('draws only the lines in view of five thousand sends', () => {
        const summaries = Array.from({ length: 5000 }, (_, index) =>
            summaryOf(`00000000-0000-4000-8000-${String(index).padStart(12, '0')}`),
        );

        historyStore.getState().setSummaries(WS, summaries);
        draw();

        expect(screen.getAllByRole('option').length).toBeLessThan(40);
    });

    it('shows what the filter keeps, and says so when that is nothing', () => {
        historyStore
            .getState()
            .setSummaries(WS, [
                summaryOf(ID_A, { itemPath: 'orders/list', url: 'http://localhost/orders' }),
                summaryOf(ID_B, { itemPath: 'users/me', url: 'http://localhost/users' }),
            ]);
        historyStore.getState().setNarrowing(WS, { query: 'users', show: '*' }, () => true);
        draw();

        expect(screen.queryByRole('option', { name: '/orders' })).toBeNull();
        expect(row('/users')).toBeVisible();

        act(() => {
            historyStore.getState().setNarrowing(WS, { query: 'nothing', show: '*' }, () => true);
        });

        expect(screen.getByText('No send matches the filter')).toBeVisible();
    });

    it('lets go of the picks with Escape', () => {
        historyStore.getState().setSummaries(WS, [summaryOf(ID_A)]);
        historyStore.getState().toggleSelected(WS, ID_A);
        draw();

        fireEvent.keyDown(row('/orders'), { key: 'Escape' });

        expect(history().selected).toEqual([]);
    });
});

describe('one row of the history', () => {
    function drawRows(): void {
        historyStore
            .getState()
            .setSummaries(WS, [
                summaryOf(ID_A, { url: 'http://localhost/a' }),
                summaryOf(ID_B, { url: 'http://localhost/b' }),
            ]);
        draw();
    }

    it('opens the send in the detail when the row is taken', () => {
        drawRows();

        fireEvent.click(screen.getByText('/b'));

        expect(history().openId).toBe(ID_B);
    });

    it('picks the send to compare or delete from its box, without opening it', () => {
        drawRows();

        fireEvent.click(
            screen.getByRole('checkbox', { name: 'Pick GET http://localhost/a to compare' }),
        );

        expect(history().selected).toEqual([ID_A]);
        expect(history().openId).toBeNull();
    });

    /** The box is no tab stop, so the keyboard reaches it through the row: Enter opens, space picks. */
    it('picks the send with space and opens it with Enter, from the row', () => {
        drawRows();

        fireEvent.keyDown(row('/b'), { key: ' ' });

        expect(history().selected).toEqual([ID_B]);
        expect(history().openId).toBeNull();

        fireEvent.keyDown(row('/b'), { key: 'Enter' });

        expect(history().openId).toBe(ID_B);
        expect(history().selected).toEqual([ID_B]);

        fireEvent.keyDown(row('/b'), { key: ' ' });

        expect(history().selected).toEqual([]);
    });

    it('keeps the verb in every row while something is picked', () => {
        drawRows();

        fireEvent.keyDown(row('/a'), { key: ' ' });

        expect(screen.getAllByText('GET')).toHaveLength(2);
    });

    it('leaves the box out of the tab order, because the row is the stop', () => {
        drawRows();

        expect(
            screen.getByRole('checkbox', { name: 'Pick GET http://localhost/a to compare' }),
        ).toHaveAttribute('tabindex', '-1');
        expect(row('/a')).toHaveAttribute('tabindex', '0');
    });

    it('names the box by the request it picks', () => {
        render(<HistoryRow summary={summaryOf(ID_A)} workspaceId={WS} />, {
            wrapper: AppProviders,
        });

        expect(
            screen.getByRole('checkbox', { name: 'Pick GET http://localhost/orders to compare' }),
        ).toBeVisible();
    });
});

describe('the name of a day', () => {
    it('says today and yesterday before the date', () => {
        render(
            <>
                <HistoryDayRow day="October 2" near="today" />
                <HistoryDayRow day="October 1" near="yesterday" />
                <HistoryDayRow day="September 30" near={null} />
            </>,
            { wrapper: AppProviders },
        );

        expect(screen.getByText('Today, October 2')).toBeVisible();
        expect(screen.getByText('Yesterday, October 1')).toBeVisible();
        expect(screen.getByText('September 30')).toBeVisible();
    });
});
