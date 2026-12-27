import { success } from '@mandor/ipc';
import type { ScriptEntry } from '@mandor/schema';
import { EMPTY_SCRIPT_CONTEXT } from '@mandor/script';
import { bridge } from '@mandor/shell';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EventScript } from '../../../src/components/scripts/EventScript.js';
import { AppProviders } from '../../support/app-providers.js';

function shown(entry: ScriptEntry | undefined) {
    const onChange = vi.fn();

    render(
        <AppProviders>
            <EventScript
                context={EMPTY_SCRIPT_CONTEXT}
                entry={entry}
                modelKey="mandor://local/events/connection/alpha:script:onConnect"
                onChange={onChange}
                place={{ event: 'onConnect', level: 'connection', workspaceId: 'events' }}
            />
        </AppProviders>,
    );

    return onChange;
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('the script of one moment (EventScript)', () => {
    it('lays the band of a text that would not run over the text, which stays editable', async () => {
        shown({ source: 'mandor.socket.send("hi")' });

        expect(await screen.findByText('It does not run until you approve it')).toBeVisible();
        expect((await editorAt(0)).text()).toBe('mandor.socket.send("hi")');
    });

    it('drops the band of every script once the person trusts the workspace', async () => {
        const status = vi.spyOn(bridge.scripts, 'status');

        shown({ source: 'mandor.socket.send("hi")' });
        await screen.findByText('It does not run until you approve it');
        status.mockResolvedValue(success({ statuses: ['approved'] }));
        fireEvent.click(screen.getByRole('button', { name: 'Trust this workspace' }));

        await waitFor(() => {
            expect(screen.queryByText('It does not run until you approve it')).toBeNull();
        });
    });

    it('hands back the text typed, with the switch as the person set it', async () => {
        const onChange = shown({ source: '', enabled: false });

        (await editorAt(0)).typeOver('a()');

        expect(onChange).toHaveBeenLastCalledWith({ source: 'a()', enabled: false });
    });

    it('opens an empty editor for a moment with no script', async () => {
        const onChange = shown(undefined);

        (await editorAt(0)).typeOver('b()');

        expect(onChange).toHaveBeenLastCalledWith({ source: 'b()' });
    });
});
