import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ActivityEmpty } from '../../../src/renderer/activity/components/panel/ActivityEmpty.js';
import { FaultActionsContext } from '../../../src/renderer/activity/fault-actions.js';
import { AppProviders } from '../support/app-providers.js';

describe('a timeline that holds nothing (ActivityEmpty)', () => {
    it('opens the connection from its line while it is shut', () => {
        const connect = vi.fn();

        render(
            <FaultActionsContext value={{ connect, connectWithoutScripts: vi.fn() }}>
                <ActivityEmpty count={0} />
            </FaultActionsContext>,
            { wrapper: AppProviders },
        );
        fireEvent.click(screen.getByRole('button', { name: 'Open the connection' }));

        expect(connect).toHaveBeenCalledOnce();
    });

    it('says nothing came yet while it is open', () => {
        render(<ActivityEmpty count={0} />, { wrapper: AppProviders });

        expect(screen.getByText('No activity yet')).toBeVisible();
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('goes with the first entry', () => {
        render(<ActivityEmpty count={1} />, { wrapper: AppProviders });

        expect(screen.queryByText('No activity yet')).toBeNull();
    });
});
