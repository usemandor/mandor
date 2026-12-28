import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChangeDiffCard } from '../src/components/changes/ChangeDiffCard.js';
import { detailOfChange, forgetChanges, Wrapper } from './support/change-fixtures.js';

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.setState({ activeOriginId: 'team' });
});

afterEach(() => {
    cleanup();
    forgetChanges();
    shellStore.getState().reset();
});

function shown() {
    return render(<ChangeDiffCard at={0} change={detailOfChange()} />, { wrapper: Wrapper });
}

describe('the difference of one file (ChangeDiffCard)', () => {
    it('says a file over the limit is not compared, and up to what size it is', async () => {
        vi.spyOn(bridge.changes, 'diff').mockResolvedValue(success({ parts: null, overMb: 2 }));
        shown();

        expect(await screen.findByText('Too large to compare here')).toBeVisible();
        expect(screen.getByText(/It is over 2 MB/u)).toBeVisible();
    });

    it('says the kind of a workspace by the name of its app', async () => {
        const rows = [{ kind: 'added' as const, line: { text: 'sync' }, after: 1 }];

        vi.spyOn(bridge.changes, 'diff').mockResolvedValue(
            success({ parts: [{ name: 'kind', rows }] }),
        );
        shown();

        expect(await screen.findByText('Request')).toBeVisible();
    });
});
