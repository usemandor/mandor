import { failure, ROOT_GROUP_ID } from '@mandor/ipc';
import { createMessageItem } from '@mandor/schema';
import { selectGroupOfTab, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { scheduleMessageWrite } from '../../../src/renderer/features/messages/lib/pending-message-write.js';

import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';
import { openHere, openInNew } from '../../../src/renderer/sheet/lib/open-from-sheet.js';
import { noteFailedWrite } from '../../../src/renderer/sheet/lib/sheet-write-failures.js';
import { SHEET_KINDS } from '../../../src/renderer/sheet/sheet-kinds.js';
import { outboundPortOf } from '../support/outbound-port-of.js';

const RESOURCE = 'mandor://local/events/item/saludo';
const FROM = { kind: 'message', name: 'Saludo', resource: RESOURCE, tabId: RESOURCE } as const;

const opened: string[] = [];
let offPort: () => void = () => undefined;

beforeEach(() => {
    opened.length = 0;
    shellStore.getState().reset();
    shellStore
        .getState()
        .openTab(ROOT_GROUP_ID, { id: RESOURCE, kind: 'item', resource: RESOURCE });
    offPort = registerOutboundPort({
        ...outboundPortOf({
            send: () => Promise.resolve(),
            subscribe: () => () => undefined,
            targets: () => [],
        }),
        open: (id) => {
            opened.push(id);
        },
    });
});

afterEach(() => {
    offPort();
    shellStore.getState().reset();
});

describe('leaving a sheet for a connection', () => {
    /** A connection that did not take the item leaves the reader where they were. */
    it('keeps the sheet when the connection ends up without the item', async () => {
        await openHere(FROM, 'gone');

        expect(opened).toEqual(['gone']);
        expect(selectGroupOfTab(shellStore.getState(), RESOURCE)).toBe(ROOT_GROUP_ID);
    });

    it('keeps the sheet when no connection could be made', async () => {
        await openInNew(FROM, {
            connectionName: 'New connection',
            notify: () => undefined,
            transport: SHEET_KINDS.message.transport,
        });

        expect(selectGroupOfTab(shellStore.getState(), RESOURCE)).toBe(ROOT_GROUP_ID);
    });

    it('keeps the sheet, with no connection opened, when its last change was refused', async () => {
        const write = vi
            .spyOn(asyncBridge.collections, 'writeItem')
            .mockResolvedValue(failure('fs-write', 'refused'));
        const message = createMessageItem({ name: 'Saludo', payload: 'hi', payloadType: 'text' });

        scheduleMessageWrite(RESOURCE, message, () => {
            noteFailedWrite(RESOURCE);
        });
        await openHere(FROM, 'gone');

        expect(write).toHaveBeenCalled();
        expect(opened).toEqual([]);
        expect(selectGroupOfTab(shellStore.getState(), RESOURCE)).toBe(ROOT_GROUP_ID);
        write.mockRestore();
    });

    it('offers a message to WebSocket and an operation to GraphQL', () => {
        expect(SHEET_KINDS.message.transport).toBe('websocket');
        expect(SHEET_KINDS.operation.transport).toBe('graphql');
    });
});
