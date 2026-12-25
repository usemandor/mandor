import { success, type ConflictDetail } from '@mandor/ipc';
import { bridge, conflictResource, conflictTabId, TabProvider } from '@mandor/shell';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConflictTab } from '../src/components/conflict/ConflictTab.js';
import { forgetDrafts, Wrapper } from './support/conflict-fixtures.js';

/** The auth of a request that each side turned into another form: one question for the whole. */
const AUTH_CLASH: ConflictDetail = {
    conflicts: [
        {
            base: { value: { type: 'basic', username: 'ana', password: 'a' } },
            id: 'auth',
            ours: { value: { type: 'digest', username: 'bea', password: 'b' } },
            path: ['auth'],
            shape: 'value',
            stamp: 'first',
            theirs: { value: { inherit: true } },
        },
    ],
    entity: { area: 'collections', path: 'users/get', workspaceId: 'payments' },
    id: 'bbbbbbbbbbbbbbbb',
    name: 'Get users',
};

const TAB = conflictTabId(AUTH_CLASH.id);
const RESOURCE = conflictResource('team', 'payments', AUTH_CLASH.id);

beforeEach(() => {
    forgetDrafts();
    vi.spyOn(bridge.conflict, 'read').mockResolvedValue(success(AUTH_CLASH));
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('a clash about a value both sides turned into another form', () => {
    it('shows each side whole and writes the one picked', async () => {
        const resolve = vi.spyOn(bridge.conflict, 'resolve').mockResolvedValue(success({}));

        render(
            <TabProvider value={{ resource: RESOURCE, tabId: TAB }}>
                <ConflictTab />
            </TabProvider>,
            { wrapper: Wrapper },
        );
        await screen.findByRole('heading', { level: 1 });

        const table = screen.getByRole('table');

        // The code of each side is painted token by token: the table reads it as one text.
        expect(table).toHaveTextContent('"username": "bea"');
        expect(table).toHaveTextContent('"inherit": true');

        fireEvent.click(screen.getByRole('checkbox', { name: 'Use incoming for auth' }));
        fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));

        expect(await screen.findByText('Conflict resolved')).toBeInTheDocument();
        expect(resolve).toHaveBeenCalledWith({
            choices: { auth: { pick: 'theirs' } },
            id: AUTH_CLASH.id,
            seen: { auth: 'first' },
        });
    });
});
