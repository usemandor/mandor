import { failure, success, type ChangeList, type ChangeSummary } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChangesPage } from '../src/components/changes/ChangesPage.js';
import {
    changeOf,
    detailOfChange,
    DIFF,
    fileOf,
    forgetChanges,
    titleOf,
    Wrapper,
} from './support/change-fixtures.js';

const EDIT = changeOf({ mine: true, unsynced: true });
const DELETION = changeOf({
    id: 'b1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0',
    title: titleOf({ verb: 'delete', what: 'collection', name: 'Users' }),
});

function pageOf(changes: ChangeSummary[], next: ChangeList['next'] = null): ChangeList {
    return { changes, next, pending: 2 };
}

/** Waits for the history to be asked for again: it is read after a moment of calm. */
async function asked(list: { mock: { calls: unknown[] } }, before: number): Promise<void> {
    await act(async () => {
        await vi.waitFor(() => {
            expect(list.mock.calls.length).toBeGreaterThan(before);
        });
    });
    await act(() => Promise.resolve());
}

/** The page over these changes, with the detail and the difference of any of them. */
async function open(changes: ChangeSummary[] = [EDIT, DELETION]) {
    const list = vi.spyOn(bridge.changes, 'list').mockResolvedValue(success(pageOf(changes)));

    vi.spyOn(bridge.changes, 'read').mockImplementation(({ change }) => {
        const found = changes.find((each) => each.id === change) ?? EDIT;
        const files = [fileOf(), fileOf({ name: 'List users', mark: 'deleted' })];

        return Promise.resolve(success(detailOfChange({ ...found, files })));
    });
    vi.spyOn(bridge.changes, 'diff').mockResolvedValue(success(DIFF));

    render(<ChangesPage />, { wrapper: Wrapper });
    await asked(list, 0);

    return list;
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'team' });
});

afterEach(() => {
    cleanup();
    forgetChanges();
    shellStore.getState().reset();
});

describe('the history of an origin (ChangesPage)', () => {
    it('opens on the newest change, with its difference beside it', async () => {
        await open();

        expect(
            await screen.findByRole('heading', { level: 1, name: 'Edit Get users' }),
        ).toBeVisible();
        expect(await screen.findByText('https://new.example.com')).toBeVisible();
        expect(bridge.changes.read).toHaveBeenCalledWith({ id: 'team', change: EDIT.id });
        expect(screen.getByText('2 changes not synced')).toBeVisible();
    });

    /** A tab out of sight is taken down: coming back must not build the page piece by piece. */
    it('comes back whole at once, and reads again behind', async () => {
        const list = await open();

        await screen.findByText('https://new.example.com');
        cleanup();

        const late = new Promise<never>(() => undefined);

        list.mockReturnValue(late);
        vi.spyOn(bridge.changes, 'read').mockReturnValue(late);
        vi.spyOn(bridge.changes, 'diff').mockReturnValue(late);

        const before = list.mock.calls.length;

        render(<ChangesPage />, { wrapper: Wrapper });

        expect(screen.getByRole('heading', { level: 1, name: 'Edit Get users' })).toBeVisible();
        expect(screen.getByText('https://new.example.com')).toBeVisible();
        expect(screen.getByText('2 changes not synced')).toBeVisible();
        await asked(list, before);
    });

    it('says which origin the history is of, also when there is nothing in it (ChangeOrigin)', async () => {
        shellStore.setState({ origins: [{ id: 'team', name: 'Payments team', kind: 'local' }] });
        await open();
        expect(screen.getByText('Payments team')).toBeVisible();

        cleanup();
        forgetChanges();
        await open([]);
        expect(screen.getByText('Payments team')).toBeVisible();
    });

    it('shows the history of the origin it was asked for', async () => {
        shellStore.getState().showChangesOf('local');
        const list = await open();

        expect(list).toHaveBeenCalledWith(expect.objectContaining({ id: 'local' }));
    });

    it('marks a change as reverted at once and reads the history again', async () => {
        const list = await open();
        const undo = vi
            .spyOn(bridge.changes, 'undo')
            .mockResolvedValue(success({ status: 'done', left: [] }));
        const reads = list.mock.calls.length;

        fireEvent.click(await screen.findByRole('button', { name: 'Revert all' }));
        // The whole change, and the file on screen with it.
        expect(screen.getAllByText('Reverted')).toHaveLength(2);
        await asked(list, reads);

        expect(undo).toHaveBeenCalledWith({ id: 'team', change: EDIT.id, rename: false });
    });

    it('gives the button back, saying why, when a change cannot be taken back', async () => {
        await open();
        vi.spyOn(bridge.changes, 'undo').mockResolvedValue(
            success({ status: 'blocked', blocks: [{ reason: 'conflict', name: 'Get users' }] }),
        );

        fireEvent.click(await screen.findByRole('button', { name: 'Revert all' }));

        expect(await screen.findByText('Get users clashes with later changes.')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Revert all' })).toBeVisible();
    });

    it('reads again when the history moves under it', async () => {
        let moved: () => void = () => undefined;

        vi.spyOn(bridge.changes, 'onMoved').mockImplementation((handler) => {
            moved = handler;

            return () => undefined;
        });
        const list = await open();
        const reads = list.mock.calls.length;

        act(() => {
            moved();
        });
        await asked(list, reads);
    });

    it('says an origin with no history has none', async () => {
        await open([]);

        expect(screen.getByText('No changes yet')).toBeVisible();
    });

    it('offers to try again when the history cannot be read', async () => {
        const list = vi.spyOn(bridge.changes, 'list').mockResolvedValue(failure('fs-read', 'no'));

        render(<ChangesPage />, { wrapper: Wrapper });
        await asked(list, 0);
        list.mockResolvedValue(success(pageOf([])));
        fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));

        expect(await screen.findByText('No changes yet')).toBeVisible();
    });
});
