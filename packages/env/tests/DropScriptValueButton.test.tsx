import { MessagesProvider } from '@mandor/i18n';
import { failure, success } from '@mandor/ipc';
import { bridge } from '@mandor/shell';
import { ToastProvider, TooltipProvider, type ToastRequest } from '@mandor/ui';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DropScriptValueButton } from '../src/components/commands/DropScriptValueButton.js';
import { envStore } from '../src/env-store.js';

const PLACE = { workspaceId: 'pagos', environmentId: 'prod' };
const SET = [{ name: 'host', preview: 'script.test' }];

async function press(onNotify: (request: ToastRequest) => void = vi.fn()): Promise<void> {
    envStore.getState().showScriptVariables('pagos', 'prod', SET);
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider
                    messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}
                    onNotify={onNotify}
                >
                    <DropScriptValueButton name="host" place={PLACE} />
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>,
    );

    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Remove the value a script set' }));
        await Promise.resolve();
    });
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the button that goes back to the written value', () => {
    it('lets go of that name in that place, in main and in the window', async () => {
        const drop = vi.spyOn(bridge.scripts, 'dropVariable').mockResolvedValue(success({}));

        await press();

        expect(drop).toHaveBeenCalledWith({ ...PLACE, name: 'host' });
        expect(envStore.getState().scriptVariables).toEqual({ pagos: { prod: [] } });
    });

    it('tells why main refused, and keeps showing what goes out', async () => {
        const onNotify = vi.fn();

        vi.spyOn(bridge.scripts, 'dropVariable').mockResolvedValue(failure('not-found', 'none'));
        await press(onNotify);

        expect(onNotify).toHaveBeenCalledWith(
            expect.objectContaining({
                title: 'That is not there anymore, so nothing was written.',
            }),
        );
        expect(envStore.getState().scriptVariables).toEqual({ pagos: { prod: SET } });
    });
});
