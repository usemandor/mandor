import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { createOrigin } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { TooltipProvider } from '@mandor/ui';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RemoveOriginDialog } from '../src/components/dialog/RemoveOriginDialog.js';

const TEAM = createOrigin({ id: 'team', name: 'Team', url: 'https://github.com/team/api.git' });

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>{children}</TooltipProvider>
        </MessagesProvider>
    );
}

describe('the remove origin dialog', () => {
    it('unlocks only when the name is typed by hand', async () => {
        const onConfirm = vi.fn();

        vi.spyOn(bridge.changes, 'pending').mockResolvedValue(
            success({ pending: 2, workspaces: 1 }),
        );
        render(<RemoveOriginDialog onCancel={vi.fn()} onConfirm={onConfirm} origin={TEAM} />, {
            wrapper: Wrapper,
        });
        const dialog = await screen.findByRole('alertdialog', {
            name: 'Remove Team from the list?',
        });
        const confirm = within(dialog).getByRole('button', { name: 'Remove Team' });

        expect(dialog).toHaveTextContent('2 unsynced changes are lost.');
        expect(confirm).toBeDisabled();

        const box = within(dialog).getByRole('textbox', { name: 'Type Team to confirm' });

        box.textContent = 'Team';
        fireEvent.input(box);
        fireEvent.click(confirm);

        expect(onConfirm).toHaveBeenCalledWith(TEAM);
    });

    it('stays shut while there is nothing to ask about', () => {
        render(<RemoveOriginDialog onCancel={vi.fn()} onConfirm={vi.fn()} origin={null} />, {
            wrapper: Wrapper,
        });

        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
});
