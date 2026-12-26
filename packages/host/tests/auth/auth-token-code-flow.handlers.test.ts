import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it, vi } from 'vitest';

import { PLACE, useTokenHandlers, writeAuth } from './token-handlers-fixture.js';

const browser = vi.hoisted(() => ({
    openExternal: vi.fn<(url: string) => Promise<void>>(() => Promise.resolve()),
}));

vi.mock('electron', async () => (await import('./electron-double.js')).electronMock(browser));

const context = useTokenHandlers();

describe('the auth token handlers of the host, with a code flow', () => {
    it('opens the browser and keeps the token it traded for', async () => {
        await writeAuth(context.root, [
            '  type: oauth2-code-pkce',
            `  authorizationUrl: ${context.server.origin}/authorize`,
            `  tokenUrl: ${context.server.origin}/token`,
            '  clientId: client',
        ]);
        browser.openExternal.mockImplementation(async (raw) => {
            const url = new URL(raw);
            const back = new URL(url.searchParams.get('redirect_uri') ?? '');

            back.searchParams.set('code', 'the-code');
            back.searchParams.set('state', url.searchParams.get('state') ?? '');
            await fetch(back);
        });

        const fetched = await context.ipc.call(CHANNELS.authTokenFetch, PLACE);

        expect(fetched).toMatchObject({ ok: true, value: { state: 'valid' } });
        expect(browser.openExternal).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(fetched)).not.toContain('the-refresh-token');
    });
});

/** Below the range of the ports the system hands out, and apart from the one of the flow tests. */
const FIXED_PORT = 28432;

describe('asking for a token again while a sign-in waits at the browser', () => {
    /** The port is fixed on purpose: the attempt left behind has to give it back first. */
    it('opens the browser again and answers both calls with what the new one grants', async () => {
        const opened: URL[] = [];

        await writeAuth(context.root, [
            '  type: oauth2-code-pkce',
            `  authorizationUrl: ${context.server.origin}/authorize`,
            `  tokenUrl: ${context.server.origin}/token`,
            '  clientId: client',
            `  redirectPort: ${String(FIXED_PORT)}`,
        ]);
        browser.openExternal.mockReset();
        browser.openExternal.mockImplementation((raw) => {
            opened.push(new URL(raw));

            return Promise.resolve();
        });

        const first = context.ipc.call(CHANNELS.authTokenFetch, PLACE);

        await vi.waitFor(() => {
            expect(opened).toHaveLength(1);
        });

        const second = context.ipc.call(CHANNELS.authTokenFetch, PLACE);

        await vi.waitFor(() => {
            expect(opened).toHaveLength(2);
        });

        const back = new URL(opened[1]?.searchParams.get('redirect_uri') ?? '');

        back.searchParams.set('code', 'the-code');
        back.searchParams.set('state', opened[1]?.searchParams.get('state') ?? '');
        await fetch(back);

        await expect(second).resolves.toMatchObject({ ok: true, value: { state: 'valid' } });
        await expect(first).resolves.toMatchObject({ ok: true, value: { state: 'valid' } });
        expect(context.server.requests).toHaveLength(1);
    });
});
