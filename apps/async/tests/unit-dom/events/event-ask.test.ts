import { success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import type { MessageKind } from '../../../src/renderer/composer/composed-kind.js';
import { eventAsk } from '../../../src/renderer/events/event-ask.js';
import { EVENT_KINDS } from '../../../src/renderer/events/event-kinds.js';
import { echo } from '../support/echo.js';

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');
const writeItem = vi.spyOn(asyncBridge.collections, 'writeItem');

const KINDS: readonly MessageKind[] = ['message', 'socketio'];

function mount(kind: MessageKind): void {
    EVENT_KINDS[kind].store.getState().select('alpha', {
        event: '',
        payload: '',
        payloadType: 'json',
        schema: '',
        eventName: 'saludo',
        eventResource: 'mandor://local/events/item/saludo',
    });
}

beforeEach(() => {
    for (const kind of KINDS) {
        EVENT_KINDS[kind].store.getState().reset();
    }

    writeItem.mockReset().mockResolvedValue(success({}));
});

describe.each(KINDS)('what is asked before a %s a connection holds goes (event-ask)', (kind) => {
    it('is nothing while there is nothing to lose', () => {
        expect(eventAsk(kind, 'alpha')).toBeNull();

        mount(kind);

        expect(eventAsk(kind, 'alpha')).toBeNull();
    });

    it('names the message that was edited, and saving puts it back in its file', async () => {
        readItem.mockResolvedValue(success({ kind, name: 'saludo', payload: '' }));
        mount(kind);
        EVENT_KINDS[kind].store.getState().setPayload('alpha', 'hola');

        const ask = eventAsk(kind, 'alpha');

        expect(ask?.words(echo).title).toBe('shell:unsavedTitle saludo');
        await expect(ask?.save?.()).resolves.toBeNull();
        expect(writeItem.mock.calls.map(([input]) => input)).toMatchObject([
            { fields: { kind, payload: 'hola' }, path: 'saludo', workspaceId: 'events' },
        ]);
        expect(eventAsk(kind, 'alpha')).toBeNull();
    });
});
