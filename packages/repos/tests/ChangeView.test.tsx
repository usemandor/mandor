import { failure, success, type ChangeDetail, type ChangeDiff } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { allByPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChangeView } from '../src/components/changes/ChangeView.js';
import { changesPageStore } from '../src/lib/changes-page-store.js';
import {
    detailOfChange,
    DIFF,
    fileOf,
    forgetChanges,
    titleOf,
    Wrapper,
} from './support/change-fixtures.js';

const TWO = detailOfChange({
    files: [
        fileOf(),
        fileOf({ kind: 'environment', name: 'Production', mark: 'deleted', method: undefined }),
    ],
    added: 3,
    removed: 2,
});

async function open(detail: ChangeDetail = TWO, diff: ChangeDiff = DIFF) {
    vi.spyOn(bridge.changes, 'read').mockResolvedValue(success(detail));
    const asked = vi.spyOn(bridge.changes, 'diff').mockResolvedValue(success(diff));

    act(() => {
        render(<ChangeView change={detail.id} />, { wrapper: Wrapper });
    });
    await act(() => Promise.resolve());
    await act(() => Promise.resolve());

    return asked;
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

describe('one change of an origin (ChangeView, ChangeHeader)', () => {
    it('says who made it, how much it did and its files by place (ChangeFiles, ChangedPlaceRow, PlaceRow, ChangeMark)', async () => {
        await open();

        expect(screen.getByRole('heading', { level: 1, name: 'Edit Get users' })).toBeVisible();
        expect(screen.getByRole('img', { name: '3 lines added' })).toBeVisible();
        expect(screen.getByRole('img', { name: '2 lines removed' })).toBeVisible();
        expect(screen.getByText('a1b2c3d')).toBeVisible();
        expect(screen.getByText('Payments, Users')).toBeVisible();
        expect(screen.getByRole('option', { name: /Production/ })).toBeVisible();
    });

    it('shows the difference by parts, a secret by its name (ChangeDiffLines, ChangeDiffLine, LineText)', async () => {
        await open();

        expect(screen.getByRole('heading', { level: 3 })).toBeVisible();
        expect(screen.getByText('https://old.example.com')).toBeVisible();
        expect(screen.getByText(/token: /)).toBeVisible();
    });

    it('asks for the difference of the file pressed, one at a time (ChangeFileRow)', async () => {
        const asked = await open();

        act(() => {
            fireEvent.click(screen.getByRole('option', { name: /Production/ }));
        });
        await act(() => Promise.resolve());

        expect(asked).toHaveBeenLastCalledWith(expect.objectContaining({ file: 1, view: 'parts' }));
    });

    it('asks for the text of the file when that view is chosen (ChangeDiffBar, ChangeViewSwitch, ViewSwitch, ViewOption)', async () => {
        const asked = await open();

        act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Text' }));
        });
        await act(() => Promise.resolve());

        expect(asked).toHaveBeenLastCalledWith(expect.objectContaining({ view: 'text' }));
        expect(changesPageStore.getState().view).toBe('text');
    });

    it('takes back one file alone, restoring what was deleted (ChangeWayBack)', async () => {
        await open();
        const undo = vi
            .spyOn(bridge.changes, 'undo')
            .mockResolvedValue(success({ status: 'done', left: [] }));

        act(() => {
            fireEvent.click(screen.getByRole('option', { name: /Production/ }));
        });
        await act(() => Promise.resolve());
        act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
        });
        await act(() => Promise.resolve());

        expect(undo).toHaveBeenCalledWith(expect.objectContaining({ file: 1 }));
        expect(screen.getByText('Restored')).toBeVisible();
    });

    it('offers only the whole way back for a change of one file, and none for a way back', async () => {
        await open(detailOfChange());

        expect(screen.getByRole('button', { name: 'Revert' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Revert all' })).toBeNull();
        cleanup();

        await open(detailOfChange({ title: titleOf({ undoes: 'revert' }) }));

        expect(screen.queryByRole('button', { name: /Revert|Restore/ })).toBeNull();
    });

    it('shows nothing of a file whose secrets cannot be told apart (ChangeDiffCard)', async () => {
        await open(TWO, { parts: null });

        expect(screen.queryByRole('list', { name: 'Differences' })).toBeNull();
        expect(screen.getByText('This cannot be shown')).toBeVisible();
    });

    it('holds the shape of the change until it is read (ChangeSkeleton, ChangeHeaderSkeleton, ChangeFilesSkeleton, ChangeDiffSkeleton, ChangeBody, ChangeBodyFiles, ChangeBodyDiff)', async () => {
        vi.spyOn(bridge.changes, 'read').mockReturnValue(new Promise(() => undefined));
        render(<ChangeView change={TWO.id} />, { wrapper: Wrapper });

        // One wait is said once, however many places are drawn for it.
        expect(screen.getAllByRole('status')).toHaveLength(1);
        expect(screen.getByRole('button', { name: 'Text' })).toBeVisible();
        expect(allByPart('change-body')).toHaveLength(1);
        await waitFor(() => {
            expect(allByPart('skeleton').length).toBeGreaterThan(10);
        });
    });

    it('says a change it cannot read', async () => {
        vi.spyOn(bridge.changes, 'read').mockResolvedValue(failure('not-found', 'gone'));

        act(() => {
            render(<ChangeView change={TWO.id} />, { wrapper: Wrapper });
        });
        await act(() => Promise.resolve());
        await act(() => Promise.resolve());

        expect(screen.getByText('The history could not be read')).toBeVisible();
    });
});
