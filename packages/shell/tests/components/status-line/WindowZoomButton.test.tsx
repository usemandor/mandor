import { MessagesProvider } from '@mandor/i18n';
import { windowBridge } from '@mandor/ipc/testing';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act, type PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WindowZoomButton } from '../../../src/components/status-line/WindowZoomButton.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

function Providers({ children }: PropsWithChildren) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>{children}</TooltipProvider>
        </MessagesProvider>
    );
}

/** Main answers that the window stands at this percent. */
async function renderAt(percent: number) {
    const zoom = vi
        .spyOn(windowBridge().window, 'zoom')
        .mockResolvedValue({ ok: true, value: { percent } });

    render(<WindowZoomButton />, { wrapper: Providers });
    await act(() => Promise.resolve());

    return zoom;
}

describe('WindowZoomButton', () => {
    it('says nothing while the window is at the size of the app', async () => {
        await renderAt(100);

        expect(screen.queryByRole('button')).toBeNull();
    });

    it('says the percent and goes back to the size of the app when pressed', async () => {
        const zoom = await renderAt(144);
        const button = screen.getByRole('button', { name: 'Zoom 144%: reset to 100%' });

        expect(button).toHaveTextContent('144%');

        fireEvent.click(button);

        expect(zoom).toHaveBeenLastCalledWith({ step: 'reset' });
    });
});
