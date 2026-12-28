import { failure, success, type ConflictDetail, type ConflictSummary } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConflictsPage } from '../src/components/conflict/ConflictsPage.js';
import { conflictsPageStore } from '../src/lib/conflicts-page-store.js';
import { detailOf, forgetPage, summaryOf, Wrapper } from './support/conflict-fixtures.js';

const FIRST = summaryOf();
const SECOND = summaryOf({
    id: 'bbbbbbbbbbbbbbbb',
    entity: { area: 'environment', workspaceId: 'payments', id: 'prod' },
    name: 'Production',
    method: undefined,
    place: { workspace: 'Payments' },
});

/** Opens the page on these files, each read as the detail given for it. */
async function open(
    details: readonly ConflictDetail[] = [detailOf()],
    files: readonly ConflictSummary[] = [FIRST, SECOND],
) {
    vi.spyOn(bridge.conflict, 'read').mockImplementation(({ id }) =>
        Promise.resolve(success(details.find((each) => each.id === id) ?? detailOf({ id }))),
    );
    act(() => {
        shellStore.setState({ activeOriginId: 'team', conflicts: [...files] });
        conflictsPageStore.getState().see(files);
    });
    await act(() => {
        render(<ConflictsPage />, { wrapper: Wrapper });

        return Promise.resolve();
    });
}

async function press(name: string | RegExp): Promise<void> {
    await act(() => {
        fireEvent.click(screen.getByRole('button', { name }));

        return Promise.resolve();
    });
}

function list(): HTMLElement {
    return screen.getByRole('region', { name: 'Files with conflicts' });
}

beforeEach(() => {
    shellStore.getState().reset();
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    forgetPage();
    shellStore.getState().reset();
});

describe('the files of the page (usePageFiles, ConflictFileList, ConflictFileEntries)', () => {
    it('says nothing clashes when nothing does', async () => {
        await open([], []);

        expect(screen.getByText('No conflicts')).toBeVisible();
    });

    it('lists them by place with how much is left (ConflictGroupRow, ConflictFileRow)', async () => {
        await open();

        expect(within(list()).getByText('2 files with conflicts')).toBeVisible();
        expect(within(list()).getByText('0 of 2 resolved')).toBeVisible();
        expect(within(list()).getByText('Payments, Users')).toBeVisible();
        expect(within(list()).getByText('Production')).toBeVisible();
        expect(within(list()).getAllByRole('img', { name: 'Has a conflict: 1' })).toHaveLength(2);
    });

    it('opens the file picked in the list', async () => {
        await open([detailOf(), detailOf({ id: SECOND.id, name: 'Production' })]);
        await act(() => {
            fireEvent.click(within(list()).getByText('Production'));

            return Promise.resolve();
        });

        expect(screen.getByRole('heading', { level: 1, name: 'Production' })).toBeVisible();
    });
});

// One file, read by useConflictRead, shared through useConflictFile and sent by useResolveConflict.
describe('one file (ConflictFile, ConflictHeader, ConflictAuthorFact, ConflictToolbar)', () => {
    it('says who made each side and what is left to pick', async () => {
        await open();

        expect(screen.getByRole('heading', { level: 1, name: 'Get users' })).toBeVisible();
        expect(screen.getByText(/^You, /u)).toBeVisible();
        expect(screen.getByText(/^Ana, /u)).toBeVisible();
        expect(screen.getByText('1 conflict left to choose')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Resolve' })).toBeDisabled();
    });

    it('calls a side nobody is known for the incoming one', async () => {
        await open([detailOf({ theirs: undefined })]);

        expect(screen.getByRole('button', { name: 'All of the incoming' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Use incoming in URL' })).toBeVisible();
    });

    it('takes a side of a place and lets go of it, the focus following (ConflictBandRow)', async () => {
        await open();
        await press("Use Ana's in URL");

        expect(screen.getByText('All chosen')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Change URL' })).toHaveFocus();
        expect(screen.getByText('/v3/users')).toBeVisible();
        expect(screen.queryByText('/v2/users')).toBeNull();

        await press('Change URL');

        expect(screen.getByRole('button', { name: 'Use mine in URL' })).toHaveFocus();
    });

    it('answers every place at once from the header', async () => {
        await open();
        await press("All of Ana's");

        expect(screen.getByText("Ana's", { selector: 'span' })).toBeVisible();
        // Everything picked and not yet written: no number left, and not marked as resolved.
        expect(within(list()).getByRole('img', { name: 'Has a conflict' }).textContent).toBe('');

        await press('All of mine');

        expect(screen.getByText('/v2/users')).toBeVisible();
    });

    it('shows the file as it will be written, without the marks of the merge', async () => {
        await open();

        expect(screen.getByText('Came together on its own')).toBeInTheDocument();

        await press('Result');

        expect(screen.queryByText('Came together on its own')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Use mine in URL' })).toBeNull();

        await press('Conflicts');

        expect(screen.getByRole('button', { name: 'Use mine in URL' })).toBeVisible();
    });

    it('writes what was picked and moves on to the next file', async () => {
        const resolve = vi.spyOn(bridge.conflict, 'resolve');

        await open();
        await press('All of mine');
        await press('Resolve');

        expect(resolve).toHaveBeenCalledWith({
            id: FIRST.id,
            picks: { url: 'ours' },
            seen: { url: 's1' },
        });
        expect(within(list()).getByRole('img', { name: 'Resolved' })).toBeVisible();
        expect(shellStore.getState().shownConflict).toBe(SECOND.id);
        expect(shellStore.getState().conflicts).toEqual([SECOND]);
    });

    it('goes back to a file whose answer was refused, and says why', async () => {
        vi.spyOn(bridge.conflict, 'resolve').mockResolvedValue(failure('unknown', 'no'));
        await open();
        await press('All of mine');
        await press('Resolve');

        expect(shellStore.getState().shownConflict).toBe(FIRST.id);
        expect(screen.getByRole('button', { name: 'Resolve' })).toBeEnabled();
        expect(
            screen.getAllByText('Mandor could not complete the operation.').length,
        ).toBeGreaterThan(0);
    });

    it('says it could not be read and tries again, never that it is gone', async () => {
        const read = vi
            .spyOn(bridge.conflict, 'read')
            .mockResolvedValueOnce(failure('unknown', 'no'))
            .mockResolvedValue(success(detailOf()));

        act(() => {
            shellStore.setState({ activeOriginId: 'team', conflicts: [FIRST] });
            conflictsPageStore.getState().see([FIRST]);
        });
        await act(() => {
            render(<ConflictsPage />, { wrapper: Wrapper });

            return Promise.resolve();
        });

        expect(screen.getByText('The conflict could not be read')).toBeVisible();

        await press('Try again');

        expect(read).toHaveBeenCalledTimes(2);
        expect(screen.getByRole('button', { name: 'Use mine in URL' })).toBeVisible();
    });
});
