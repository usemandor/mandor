import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { createOrigin } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EmptyOriginDialog } from '../src/components/dialog/EmptyOriginDialog.js';

const TEAM = createOrigin({ id: 'team', name: 'Team', url: 'https://github.com/team/api.git' });

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>{children}</TooltipProvider>
        </MessagesProvider>
    );
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('the empty origin dialog', () => {
    it('stays shut while there is nothing to ask about', () => {
        render(<EmptyOriginDialog onCancel={vi.fn()} onConfirm={vi.fn()} origin={null} />, {
            wrapper: Wrapper,
        });

        expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    /** Emptying is taken back from the history, so it says what goes and asks for a click. */
    it('says how many workspaces go and asks for a click', async () => {
        const onConfirm = vi.fn();

        vi.spyOn(bridge.changes, 'pending').mockResolvedValue(
            success({ pending: 0, workspaces: 3 }),
        );

        render(<EmptyOriginDialog onCancel={vi.fn()} onConfirm={onConfirm} origin={TEAM} />, {
            wrapper: Wrapper,
        });

        const dialog = await screen.findByRole('alertdialog', { name: 'Empty Team?' });
        const confirm = within(dialog).getByRole('button', { name: 'Empty Team' });

        expect(dialog).toHaveTextContent(
            'Its 3 workspaces and global variables are removed, also for everyone who shares it.',
        );
        expect(within(dialog).queryByRole('textbox')).toBeNull();

        fireEvent.click(confirm);

        expect(onConfirm).toHaveBeenCalledWith(TEAM);
    });

    it('does not confirm when it is cancelled', async () => {
        const onCancel = vi.fn();
        const onConfirm = vi.fn();

        render(<EmptyOriginDialog onCancel={onCancel} onConfirm={onConfirm} origin={TEAM} />, {
            wrapper: Wrapper,
        });

        const dialog = await screen.findByRole('alertdialog', { name: 'Empty Team?' });

        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

        expect(onCancel).toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
    });
});
