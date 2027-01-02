import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ConnectionGone } from '../../../../../src/renderer/features/connections/components/panel/ConnectionGone.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/index.js';

import { AppProviders } from '../../../support/app-providers.js';

beforeEach(() => {
    connectionsStore.getState().reset();
});

afterEach(cleanup);

describe('the tab of a connection that is no longer there', () => {
    it('says so once the list was read, and nothing while it is on its way', () => {
        render(<ConnectionGone />, { wrapper: AppProviders });

        expect(screen.queryByText('This connection is gone')).toBeNull();

        act(() => {
            connectionsStore.getState().setConnections([]);
        });

        expect(screen.getByText('This connection is gone')).toBeVisible();

        act(() => {
            connectionsStore.getState().dropList();
        });

        expect(screen.queryByText('This connection is gone')).toBeNull();
    });
});
