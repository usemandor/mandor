import { MessagesProvider } from '@mandor/i18n';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { OriginFailureToast } from '../src/index.js';
import { originFailureStore } from '../src/lib/origin-failure-store.js';

// OriginFailureToast and useOriginFailureToast under it.

afterEach(() => {
    cleanup();
    originFailureStore.setState({ code: null });
});

describe('the notice for an origin that did not open', () => {
    it('says why once and forgets it', async () => {
        render(
            <MessagesProvider preferences={{ language: 'en' }}>
                <TooltipProvider>
                    <ToastProvider
                        messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}
                    >
                        <OriginFailureToast />
                    </ToastProvider>
                </TooltipProvider>
            </MessagesProvider>,
        );
        act(() => {
            originFailureStore.setState({ code: 'origin-unreachable' });
        });

        expect(
            await screen.findByText('That address did not answer. Check it and try again.'),
        ).toBeVisible();
        expect(originFailureStore.getState().code).toBeNull();
    });
});
