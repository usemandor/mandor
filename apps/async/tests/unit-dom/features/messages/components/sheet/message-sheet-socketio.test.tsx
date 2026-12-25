import { collectionStore } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { createSocketIoMessageItem } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageSheet } from '../../../../../../src/renderer/features/messages/components/sheet/MessageSheet.js';
import type { HeldMessage } from '../../../../../../src/renderer/features/messages/lib/held-message.js';
import { messagesStore } from '../../../../../../src/renderer/features/messages/messages-store.js';
import { drawItem } from '../../../../sheet/draw-item.js';

const RESOURCE = 'mandor://local/events/item/pedido-creado';

/** Longer than the pause the writer waits for. */
const AFTER_THE_PAUSE = 2000;

const MESSAGE: HeldMessage = {
    ...createSocketIoMessageItem({
        name: 'Pedido creado',
        payload: '{ "id": 1 }',
        payloadType: 'json',
    }),
    kind: 'socketio',
};

async function draw(changes: Partial<HeldMessage> = {}): Promise<void> {
    messagesStore.getState().setMessage(RESOURCE, { ...MESSAGE, ...changes });
    drawItem(RESOURCE, <MessageSheet />);
    await editorAt(0);
}

function write(): void {
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
}

function spyOnWrite() {
    return vi.spyOn(window.mandor.collections, 'writeItem').mockResolvedValue(success({}));
}

async function pause(): Promise<void> {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);
    });
}

async function choose(type: string): Promise<void> {
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Message type' }), { key: 'ArrowDown' });

    const listbox = await screen.findByRole('listbox');

    fireEvent.click(within(listbox).getByRole('option', { name: type }));
    await pause();
}

/** Types over the line of a field, which is not a native input. */
function type(name: string, text: string): void {
    const field = screen.getByRole('textbox', { name });

    field.textContent = text;
    fireEvent.input(field);
}

function origin(): string | null {
    return byPart('sheet-origin').textContent;
}

beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    shellStore.getState().reset();
    messagesStore.getState().reset();
    collectionStore.getState().setNodes([]);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('the sheet of a Socket.IO message, read', () => {
    it('says what it is and offers a connection of its transport', async () => {
        await draw();

        expect(origin()).toContain('Socket.IO message');
        expect(screen.getByRole('button', { name: /Socket\.IO connection/u })).toBeVisible();
    });

    it('leaves out an event that says what the name says', async () => {
        await draw({ event: 'Pedido creado' });

        expect(origin()).not.toContain('event');
    });

    it('says its own event and that it waits for a reply', async () => {
        await draw({ event: 'order:created', expectAck: { enabled: true, timeoutMs: 5000 } });

        expect(origin()).toContain('event order:created');
        expect(screen.getByText('JSON, waits for a reply')).toBeVisible();
    });

    it('offers no type to choose', async () => {
        await draw();

        expect(screen.queryByRole('combobox', { name: 'Message type' })).toBeNull();
    });
});

describe('the sheet of a Socket.IO message, written', () => {
    it('writes the event of its own, under the name of the message while it has none', async () => {
        const writeItem = spyOnWrite();

        await draw();
        write();

        expect(screen.getByRole('textbox', { name: 'Event' })).toHaveAttribute(
            'data-placeholder',
            'Pedido creado',
        );
        type('Event', 'order:created');
        await pause();

        expect(writeItem.mock.lastCall?.[0].fields).toMatchObject({
            event: 'order:created',
            kind: 'socketio',
        });
    });

    it('writes no event when what is typed is the name', async () => {
        const writeItem = spyOnWrite();

        await draw();
        write();
        type('Event', 'Pedido creado');
        await pause();

        expect(writeItem.mock.lastCall?.[0].fields['event']).toBeUndefined();
    });

    it('turns the wait for a reply on, keeping the time the item had', async () => {
        const writeItem = spyOnWrite();

        await draw({ expectAck: { enabled: false, timeoutMs: 3000 } });
        write();

        const wait = screen.getByRole('button', { name: 'Wait for ack' });

        fireEvent.click(wait);
        await pause();

        expect(wait).toHaveAttribute('aria-pressed', 'true');
        expect(writeItem.mock.lastCall?.[0].fields['expectAck']).toEqual({
            enabled: true,
            timeoutMs: 3000,
        });
    });
});

describe('changing the type of a message', () => {
    it('writes the file at once, moves the address and reads the tree again', async () => {
        const writeItem = spyOnWrite();
        const tree = vi.spyOn(window.mandor.collections, 'tree');

        await draw({ event: 'order:created' });
        write();
        await choose('WebSocket');

        expect(writeItem.mock.lastCall?.[0].fields).toMatchObject({
            channel: 'order:created',
            kind: 'message',
        });
        expect(writeItem.mock.lastCall?.[0].fields['event']).toBeUndefined();
        expect(tree).toHaveBeenCalledWith({ workspaceId: 'events' });
        expect(screen.getByRole('textbox', { name: 'Channel' })).toHaveTextContent('order:created');
        expect(screen.getByRole('combobox', { name: 'Message type' })).toHaveFocus();
    });

    it('finds the wait for a reply again when the type comes back', async () => {
        const writeItem = spyOnWrite();

        await draw({ expectAck: { enabled: true, timeoutMs: 3000 } });
        write();
        await choose('WebSocket');
        await choose('Socket.IO');

        expect(writeItem.mock.lastCall?.[0].fields['expectAck']).toEqual({
            enabled: true,
            timeoutMs: 3000,
        });
        expect(screen.getByRole('button', { name: 'Wait for ack' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
    });
});
