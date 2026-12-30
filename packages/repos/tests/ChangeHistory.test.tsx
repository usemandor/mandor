import type { ChangeSummary } from '@mandor/ipc';
import { allByPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChangeHistory } from '../src/components/changes/ChangeHistory.js';
import { changesPageStore } from '../src/lib/changes-page-store.js';
import { changeOf, forgetChanges, titleOf, Wrapper } from './support/change-fixtures.js';

const MINE = changeOf({ mine: true, unsynced: true });
const THEIRS = changeOf({
    id: 'b1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0',
    title: titleOf({ verb: 'delete', what: 'collection', name: 'Users' }),
});

function show(rows: ChangeSummary[], pending: number | null = 0) {
    const more = vi.fn();

    render(
        <ChangeHistory
            list={{ rows, pending, status: 'ready', more, retry: vi.fn() }}
            selected={rows[0]?.id ?? null}
        />,
        { wrapper: Wrapper },
    );

    return more;
}

afterEach(() => {
    cleanup();
    forgetChanges();
});

describe('the timeline of an origin (ChangeHistory, ChangeRows)', () => {
    it('lists each change under its day, saying who made it (ChangeRow, ChangeDayRow)', () => {
        show([MINE, THEIRS]);

        expect(screen.getAllByRole('option')).toHaveLength(2);
        expect(screen.getByRole('option', { name: 'Edit Get users' })).toHaveAttribute(
            'aria-selected',
            'true',
        );
        expect(screen.getByRole('option', { name: 'Edit Get users' })).toHaveTextContent('You');
        expect(screen.getByRole('option', { name: 'Delete collection Users' })).toHaveTextContent(
            'Ana',
        );
        expect(screen.getByText(/7 October|October 7/)).toBeVisible();
    });

    it('marks what is still to be synced, and only that (ChangeAuthor, ChangeDot)', () => {
        show([MINE, THEIRS], 1);

        expect(screen.getAllByRole('img', { name: 'Not synced yet' })).toHaveLength(1);
        expect(screen.getByText('1 change not synced')).toBeVisible();
    });

    it('draws the shape of the timeline before the first answer (ChangeRowsSkeleton)', async () => {
        const nothing = { rows: [], pending: null, more: vi.fn(), retry: vi.fn() };

        render(<ChangeHistory list={{ ...nothing, status: 'reading' }} selected={null} />, {
            wrapper: Wrapper,
        });

        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.getByRole('searchbox', { name: 'Filter' })).toBeVisible();
        await waitFor(() => {
            expect(allByPart('change-row-skeleton')).toHaveLength(8);
        });
    });

    it('chooses the change pressed', () => {
        show([MINE, THEIRS]);
        fireEvent.click(screen.getByRole('option', { name: 'Delete collection Users' }));

        expect(changesPageStore.getState().selected).toBe(THEIRS.id);
    });

    it('narrows by what is typed (ChangeFilter)', () => {
        show([MINE]);
        const line = screen.getByRole('searchbox', { name: 'Filter' });

        line.textContent = 'users';
        fireEvent.input(line);

        expect(changesPageStore.getState().query).toBe('users');
    });

    it('asks for more once the end is near', () => {
        const more = show([MINE, THEIRS]);

        expect(more).toHaveBeenCalled();
    });

    it('says nothing about syncing for an origin that syncs with none (ChangePending)', () => {
        show([MINE], null);

        expect(screen.queryByText(/not synced|is synced/)).toBeNull();
    });
});
