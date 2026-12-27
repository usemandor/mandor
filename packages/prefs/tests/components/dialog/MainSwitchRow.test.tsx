import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { MainSwitchRow } from '../../../src/components/dialog/MainSwitchRow.js';

afterEach(cleanup);

it('draws the switch once main says what it holds, and asks main to turn it', async () => {
    const read = () => Promise.resolve(success({ on: false }));
    const write = vi.fn(() => Promise.resolve(success({})));

    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    <MainSwitchRow
                        help="What it does."
                        label="A switch"
                        read={read}
                        write={write}
                    />
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>,
    );

    expect(screen.queryByRole('switch')).toBeNull();

    const pill = await screen.findByRole('switch', { name: 'A switch' });

    fireEvent.click(pill);

    expect(write).toHaveBeenCalledWith(true);
    expect(pill).toBeChecked();
});
