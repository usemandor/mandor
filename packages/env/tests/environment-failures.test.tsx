import { MessagesProvider } from '@mandor/i18n';
import { failure } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { ToastProvider, TooltipProvider, type ToastRequest } from '@mandor/ui';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EnvironmentFailures } from '../src/components/notice/EnvironmentFailures.js';
import { envStore } from '../src/env-store.js';

const REFUSED = { title: 'Mandor could not save the requested file.', tone: 'error' };

function mounted() {
    const onNotify = vi.fn<(request: ToastRequest) => void>();

    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider
                    messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}
                    onNotify={onNotify}
                >
                    <EnvironmentFailures />
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>,
    );

    return onNotify;
}

describe('what the environment store could not do', () => {
    afterEach(() => {
        cleanup();
        envStore.getState().reset();
    });

    it('is told in a notice, and told again when it fails again', async () => {
        vi.spyOn(bridge.environment, 'create').mockResolvedValue(failure('fs-write', 'refused'));
        const onNotify = mounted();

        await act(() => envStore.getState().create('pagos', 'Local'));
        await act(() => envStore.getState().create('pagos', 'Local'));

        expect(onNotify.mock.calls.map(([request]) => request)).toMatchObject([REFUSED, REFUSED]);
    });
});
