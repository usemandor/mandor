import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChangeRows } from '../src/components/changes/ChangeRows.js';
import type { ChangeListing } from '../src/hooks/useChangeList.js';
import { changeOf, forgetChanges, Wrapper } from './support/change-fixtures.js';

afterEach(() => {
    cleanup();
    forgetChanges();
});

describe('the rows of the history (ChangeRows)', () => {
    it('asks again for the next page when the rows are read anew, as many as before', () => {
        const more = vi.fn();
        const rows = [changeOf({ id: 'one' })];
        const list: ChangeListing = {
            rows,
            pending: null,
            status: 'ready',
            more,
            retry: () => undefined,
        };
        const view = render(<ChangeRows list={list} selected={null} />, { wrapper: Wrapper });

        const asked = more.mock.calls.length;

        expect(asked).toBeGreaterThan(0);
        view.rerender(<ChangeRows list={{ ...list, rows: [...rows] }} selected={null} />);
        expect(more).toHaveBeenCalledTimes(asked + 1);
    });
});
