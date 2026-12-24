import { ROOT_GROUP_ID } from '@mandor/ipc';
import { selectGroupOfTab, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';
import { openHere, openInNew } from '../../../src/renderer/sheet/lib/open-from-sheet.js';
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

    it('offers a message to WebSocket and an operation to GraphQL', () => {
        expect(SHEET_KINDS.message.transport).toBe('websocket');
        expect(SHEET_KINDS.operation.transport).toBe('graphql');
    });
});
