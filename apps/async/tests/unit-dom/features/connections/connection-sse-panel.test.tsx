import { MessagesProvider } from '@mandor/i18n';
import { ROOT_GROUP_ID } from '@mandor/ipc';
import type { FakeBridge } from '@mandor/ipc/testing';
import { PreferencesProvider } from '@mandor/prefs';
import { shellStore } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { allByPart, byPart } from '@mandor/ui/testing';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { activityStore } from '../../../../src/renderer/activity/activity-store.js';
import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import { ConnectionTabKind } from '../../../../src/renderer/features/connections/ConnectionTabKind.js';
import { ConnectionPanel } from '../../../../src/renderer/features/connections/components/panel/ConnectionPanel.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';

const fakeBridge = asyncBridge as FakeBridge;
const RESOURCE = 'mandor://demo/payments/connection/news';
const UNMOUNT: (() => void)[] = [];

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'es' }}>
            <PreferencesProvider>
                <TooltipProvider>
                    <ToastProvider messages={{ close: 'Cerrar', label: 'Aviso', region: 'Avisos' }}>
                        {children}
                    </ToastProvider>
                </TooltipProvider>
            </PreferencesProvider>
        </MessagesProvider>
    );
}

/** One batch of what the stream said, on the screen. */
function hear(data: string, event: string | undefined): void {
    act(() => {
        fakeBridge.emitActivity({
            connectionId: 'news',
            dropped: 0,
            ended: [],
            environmentId: null,
            records: [{ at: 1, data, direction: 'in', ...(event === undefined ? {} : { event }) }],
        });
        activityStore.getState().flushActivity();
    });
}

beforeEach(() => {
    activityStore.getState().reset();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'payments' });
    shellStore.getState().openTab(ROOT_GROUP_ID, {
        id: 'news',
        kind: 'connection',
        resource: RESOURCE,
    });
    connectionsStore.getState().upsertConnection({
        id: 'news',
        name: 'News',
        transport: 'sse',
        url: 'https://example.test/events',
        headers: [],
        environmentId: null,
    });
    UNMOUNT.push(render(<ConnectionTabKind />, { wrapper: Wrapper }).unmount);
    render(<ConnectionPanel connectionId="news" resource={RESOURCE} />, { wrapper: Wrapper });
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();

    for (const unmount of UNMOUNT.splice(0)) {
        unmount();
    }
});

describe('the panel of a connection that only listens (ComposerArea)', () => {
    it('gives the activity the whole width: no message half and nothing to drag', () => {
        expect(byPart('activity-alone')).toContainElement(
            screen.getByRole('log', { name: 'Actividad' }),
        );
        expect(screen.queryByRole('region', { name: 'Mensaje' })).toBeNull();
        expect(screen.queryByRole('separator', { name: /editor/u })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Enviar' })).toBeNull();
    });

    it('says the name of each event the server named before what it carried', () => {
        hear('12.50', 'price');
        hear('hola', undefined);

        expect(allByPart('activity-event-name').map((name) => name.textContent)).toEqual(['price']);
    });

    it('says after which event the stream carried on when it comes back', () => {
        act(() => {
            fakeBridge.emitState({ connectionId: 'news', state: 'open', resumedAfter: '42' });
            activityStore.getState().flushActivity();
        });

        expect(screen.getByText('Conectada · sigue después del evento 42')).toBeVisible();
    });

    it('keeps the wait of the attempt under way', () => {
        act(() => {
            fakeBridge.emitState({
                attempt: 1,
                connectionId: 'news',
                state: 'reconnecting',
                waitMs: 2_000,
            });
        });

        expect(connectionsStore.getState().waits['news']).toBe(2_000);
    });
});
