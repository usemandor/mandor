import { collectionStore } from '@mandor/collections';
import { ROOT_GROUP_ID, success } from '@mandor/ipc';
import type { ConnectionTransport } from '@mandor/schema';
import {
    selectActiveTabId,
    selectGroupOfTab,
    shellStore,
    tabPreferences,
    UnsavedChangesDialog,
} from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import type { ComposedKind } from '../../../src/renderer/composer/composed-kind.js';
import { composerEventsStore } from '../../../src/renderer/events/composer-events-store.js';
import type { OutboundTarget } from '../../../src/renderer/outbound/outbound-port.js';
import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';
import { SheetConnections } from '../../../src/renderer/sheet/components/connections/SheetConnections.js';
import { outboundPortOf } from '../support/outbound-port-of.js';
import { drawItem } from './draw-item.js';

const RESOURCE = 'mandor://local/events/item/saludo';

const readItem = vi.spyOn(asyncBridge.collections, 'readItem');

let targets: OutboundTarget[] = [];
let offPort: () => void = () => undefined;
const opened: string[] = [];
const created: ConnectionTransport[] = [];

function target(id: string, live: boolean, transport: ConnectionTransport): OutboundTarget {
    return { id, live, name: id, transport, url: `ws://${id}` };
}

function openTab(id: string): void {
    shellStore.getState().openTab(ROOT_GROUP_ID, { id, kind: 'connection', resource: id });
}

function draw(kind: ComposedKind = 'message'): void {
    drawItem(
        RESOURCE,
        <>
            <SheetConnections kind={kind} name="Saludo" />
            <UnsavedChangesDialog />
        </>,
    );
}

/** Presses a button and lets what it sets off land in the window. */
async function press(name: string): Promise<void> {
    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name }));
        await Promise.resolve();
    });
}

function sheetTab(): string | null {
    return selectGroupOfTab(shellStore.getState(), RESOURCE);
}

function held(id: string): string | undefined {
    return composerEventsStore.getState().byConnection[id]?.eventResource;
}

beforeEach(() => {
    targets = [];
    opened.length = 0;
    created.length = 0;
    shellStore.getState().reset();
    shellStore
        .getState()
        .openTab(ROOT_GROUP_ID, { id: RESOURCE, kind: 'item', resource: RESOURCE });
    composerEventsStore.getState().reset();
    tabPreferences.setState(tabPreferences.getInitialState());
    collectionStore
        .getState()
        .setNodes([{ itemKind: 'message', kind: 'item', name: 'Otro', path: 'otro', tags: [] }]);
    readItem.mockReset().mockResolvedValue(success({ kind: 'message', name: 's', payload: 'hi' }));
    offPort = registerOutboundPort({
        ...outboundPortOf({
            subscribe: () => () => undefined,
            targets: () => targets,
        }),
        createTarget: (transport) => {
            const made = target('made', false, transport);

            created.push(transport);
            targets = [...targets, made];
            openTab(made.id);

            return Promise.resolve(made);
        },
        open: (id) => {
            opened.push(id);
            openTab(id);
        },
    });
});

afterEach(() => {
    cleanup();
    offPort();
    composerEventsStore.getState().reset();
    shellStore.getState().reset();
    tabPreferences.setState(tabPreferences.getInitialState());
});

describe('a sheet with no connection that serves it (SheetNoConnection)', () => {
    it('says so and makes one, mounts the item on it and leaves the sheet', async () => {
        targets = [target('other', true, 'graphql')];
        draw();

        expect(byPart('sheet-none')).toHaveTextContent(
            'There is no WebSocket connection in this workspace',
        );
        expect(screen.queryByRole('list', { name: 'Connections' })).toBeNull();

        await press('Create WebSocket connection');

        expect(created).toEqual(['websocket']);
        expect(held('made')).toBe(RESOURCE);
        expect(sheetTab()).toBeNull();
    });

    it('offers a GraphQL one for an operation, in its own words', () => {
        draw('operation');

        expect(byPart('sheet-none')).toHaveTextContent('ready to run');
        expect(screen.getByRole('button', { name: 'Create GraphQL connection' })).toBeVisible();
    });
});

describe('the connections a sheet offers (SheetConnectionRow, useServingConnections, useSheetActions)', () => {
    beforeEach(() => {
        targets = [
            target('up', true, 'websocket'),
            target('shut', false, 'websocket'),
            target('graph', true, 'graphql'),
        ];
    });

    it('lists those that send it, the one that would be taken first, with state and address', () => {
        draw();

        const rows = within(screen.getByRole('list', { name: 'Connections' })).getAllByRole(
            'listitem',
        );

        expect(rows).toHaveLength(2);
        expect(rows[0]).toHaveTextContent('up');
        expect(rows[0]).toHaveTextContent('ws://up');
        expect(rows[0]).toHaveTextContent('Connected');
        // The address takes what is left over, so a long name is cut before it pushes the button.
        expect(screen.getByText('up')).not.toHaveClass('shrink-0');
        expect(rows[1]).toHaveTextContent('Disconnected');
    });

    it('mounts the item on the one chosen, brings it to the front and leaves the sheet', async () => {
        draw();

        await press('Open here: shut');

        expect(opened).toEqual(['shut']);
        expect(held('shut')).toBe(RESOURCE);
        expect(sheetTab()).toBeNull();
    });

    it.each([
        ["Don't save", RESOURCE, true],
        ['Cancel', 'mandor://local/events/item/otro', false],
    ])('asks before it takes the place of unsaved work: %s', async (answer, after, leaves) => {
        openTab('up');
        composerEventsStore.getState().select('up', {
            event: '',
            eventName: 'otro',
            eventResource: 'mandor://local/events/item/otro',
            payload: 'hola',
            payloadType: 'text',
            schema: '',
        });
        composerEventsStore.getState().setPayload('up', 'hola a todos');
        draw();

        await press('Open here: up');
        await press(answer);

        expect(held('up')).toBe(after);
        expect(sheetTab() === null).toBe(leaves);
        // Turned down, the reader is back on the sheet and not on the connection.
        expect(selectActiveTabId(shellStore.getState()) === RESOURCE).toBe(!leaves);
    });

    it('makes a connection more from the heading', async () => {
        draw();

        await press('New WebSocket connection');

        expect(held('made')).toBe(RESOURCE);
        expect(sheetTab()).toBeNull();
    });
});
