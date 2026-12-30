import { success, type ConflictDetail } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConflictsPage } from '../src/components/conflict/ConflictsPage.js';
import { conflictsPageStore } from '../src/lib/conflicts-page-store.js';
import {
    clash,
    detailOf,
    forgetPage,
    line,
    summaryOf,
    Wrapper,
} from './support/conflict-fixtures.js';

const FILE = summaryOf();

async function open(detail: ConflictDetail): Promise<void> {
    vi.spyOn(bridge.conflict, 'read').mockResolvedValue(success(detail));
    act(() => {
        shellStore.setState({ activeOriginId: 'team', conflicts: [FILE] });
        conflictsPageStore.getState().see([FILE]);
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

function headersOf(ours: string[], theirs: string[]): ConflictDetail {
    return detailOf({
        parts: [{ name: 'headers', rows: [clash(['url'], ours, theirs)] }],
        result: [{ name: 'headers', lines: ours.map((text) => ({ text })) }],
    });
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    forgetPage();
    shellStore.getState().reset();
});

// useConflictLines and the rows it feeds (flat-row), inside the context of a file (conflict-file-context).
describe('the lines of a file (ConflictLines, ConflictFlatRow, ConflictPartRow)', () => {
    it('says I deleted the header my side lacks (ConflictAbsentRow, ConflictSideRow)', async () => {
        await open(headersOf([], ['X-Canal: web']));

        expect(screen.getByText('No longer exists: you deleted it')).toBeVisible();
        expect(screen.getAllByText('X-Canal: web')).toHaveLength(1);
        expect(screen.getByRole('button', { name: 'Delete it: Headers' })).toBeVisible();
        expect(screen.getByRole('button', { name: "Use Ana's in Headers" })).toBeVisible();
    });

    it('says who deleted a file and offers to keep it or delete it (ConflictRemovedRow)', async () => {
        await open(
            detailOf({
                gone: 'theirs',
                parts: [{ name: 'url', rows: [line('/v2/users')] }],
                units: [{ id: 'url', stamp: 's1' }],
                result: [{ name: 'url', lines: [{ text: '/v2/users' }] }],
            }),
        );

        expect(screen.getByText('No longer exists: Ana deleted it')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Keep it: The whole file' })).toBeVisible();

        await press('Delete it: The whole file');

        expect(screen.getByText('The file will be deleted')).toBeVisible();
    });

    it('says who it was when the other side is unnamed', async () => {
        await open({ ...headersOf(['X-Canal: web'], []), theirs: undefined });

        expect(screen.getByText('No longer exists: deleted in the incoming changes')).toBeVisible();
    });

    it('marks as done only what has a side picked', async () => {
        await open(headersOf(['mine'], ['theirs']));
        act(() => {
            conflictsPageStore.getState().setResultView(true);
        });

        const row = document.querySelector('[data-part="conflict-chosen-row"]');

        expect(row).toHaveAttribute('data-pick', 'none');
        expect(row?.querySelector('svg')).toBeNull();
    });

    it('takes both sides of a text (ConflictChosenRow, ConflictKeptRow)', async () => {
        await open(
            detailOf({
                parts: [{ name: 'body', rows: [clash(['url'], ['mine'], ['theirs'], true)] }],
            }),
        );
        await press('Use both in Body');

        expect(screen.getByText('Both, yours first')).toBeVisible();
        expect(screen.getByText('mine')).toBeVisible();
        expect(screen.getByText('theirs')).toBeVisible();
    });

    it('opens a long body on its clash with the rest folded (ConflictFoldRow)', async () => {
        const same = Array.from({ length: 60 }, (_, at) => line(`same ${String(at)}`));

        await open(
            detailOf({
                parts: [{ name: 'body', rows: [...same, clash(['url'], ['mine'], ['theirs'])] }],
            }),
        );

        expect(screen.getByRole('button', { name: 'Use mine in Body' })).toBeVisible();
        expect(screen.queryByText('same 0')).toBeNull();
        expect(screen.getByText('same 59')).toBeVisible();

        await press(/57 unchanged lines/u);

        expect(screen.getByText('same 0')).toBeVisible();
    });

    it('names a secret and never its value (ConflictText, ConflictTextRow)', async () => {
        await open(
            detailOf({
                parts: [{ name: 'variables', rows: [{ line: { text: 'token', secret: true } }] }],
                units: [],
                result: [{ name: 'variables', lines: [{ text: 'token', secret: true }] }],
            }),
        );

        expect(screen.getByText('token: secret, stays on each computer')).toBeVisible();
    });
});
