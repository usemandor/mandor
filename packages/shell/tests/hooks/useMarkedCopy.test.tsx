import { MessagesProvider } from '@mandor/i18n';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, renderHook, screen } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useMarkedCopy } from '../../src/hooks/useMarkedCopy.js';

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

function Wrapper({ children }: PropsWithChildren) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    {children}
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

function marked() {
    return renderHook(() => useMarkedCopy(), { wrapper: Wrapper });
}

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
});

describe('a copy marked on the control that made it', () => {
    it('puts the text on the clipboard and is marked for a moment, then no more', async () => {
        vi.useFakeTimers();

        const { result } = marked();

        expect(result.current.copied).toBe(false);

        await act(async () => {
            result.current.copy('orders');
            await Promise.resolve();
        });

        expect(writeText).toHaveBeenCalledWith('orders');
        expect(result.current.copied).toBe(true);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(1500);
        });

        expect(result.current.copied).toBe(false);
    });

    it('is not marked when the clipboard refuses the text, and says it failed', async () => {
        writeText.mockRejectedValue(new Error('denied'));

        const { result } = marked();

        await act(async () => {
            result.current.copy('orders');
            await Promise.resolve();
        });

        expect(result.current.copied).toBe(false);
        expect(screen.getByText('Mandor could not complete the operation.')).toBeVisible();
    });
});
