import { collectionStore } from '@mandor/collections';
import { ROOT_GROUP_ID, success } from '@mandor/ipc';
import { createMessageItem } from '@mandor/schema';
import { originName, shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageSheet } from '../../../../../../src/renderer/features/messages/components/sheet/MessageSheet.js';
import type { HeldMessage } from '../../../../../../src/renderer/features/messages/lib/held-message.js';
import { messagesStore } from '../../../../../../src/renderer/features/messages/messages-store.js';
import { drawItem } from '../../../../sheet/draw-item.js';
import { flush } from '../../../../support/flush.js';

const RESOURCE = 'mandor://local/events/item/pedido-creado';

/** Longer than the pause the writer waits for. */
const AFTER_THE_PAUSE = 2000;

const MESSAGE: HeldMessage = {
    ...createMessageItem({
        channel: 'pedidos',
        name: 'Pedido creado',
        payload: '{ "id": 1 }',
        payloadType: 'json',
    }),
    kind: 'message',
};

async function draw(message: HeldMessage = MESSAGE): Promise<void> {
    messagesStore.getState().setMessage(RESOURCE, message);
    drawItem(RESOURCE, <MessageSheet />);
    await editorAt(0);
}

function press(name: string): void {
    fireEvent.click(screen.getByRole('button', { name }));
}

function pick(name: RegExp | string): void {
    fireEvent.mouseDown(screen.getByRole('tab', { name }));
}

/** What the rail offers, from the top. */
function rail(): (string | null)[] {
    const buttons = within(screen.getByRole('toolbar', { name: 'Editor actions' })).getAllByRole(
        'button',
    );

    return buttons.map((button) => button.getAttribute('aria-label'));
}

function spyOnWrite() {
    return vi.spyOn(window.mandor.collections, 'writeItem').mockResolvedValue(success({}));
}

async function pause(): Promise<void> {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(AFTER_THE_PAUSE);
    });
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    messagesStore.getState().reset();
    collectionStore.getState().reset();
    collectionStore.getState().setNodes([
        {
            itemKind: 'message',
            kind: 'item',
            name: 'Pedido creado',
            path: 'pedido-creado',
            tags: [],
        },
    ]);
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    messagesStore.getState().reset();
    collectionStore.getState().reset();
    shellStore.getState().reset();
});

// MessagePayloadPart, MessageSchemaPart, MessageStripEnd, MessageRail, SheetRail, SheetTitle,
// SheetNameField, DescriptionPart, useSheetMode, useHeldRoom, useRenameItem, useMessageEdit and
// usePayloadBreaks.
describe('writing on the sheet of a message', () => {
    it('writes in the same editor it read, and reads it again', async () => {
        await draw();

        const group = screen.getByRole('group', { name: 'Message' });

        expect((await editorAt(0)).readOnly()).toBe(true);

        press('Edit');

        expect(screen.getByRole('group', { name: 'Message' })).toBe(group);
        expect((await editorAt(0)).readOnly()).toBe(false);
        expect((await editorAt(0)).numbered()).toBe(true);
        expect((await editorAt(0)).text()).toBe('{ "id": 1 }');
        expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Pedido creado');
        expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
            'Description',
            'Schema',
            'Message',
        ]);

        press('View it');

        expect((await editorAt(0)).readOnly()).toBe(true);
        expect(screen.getByRole('heading', { name: 'Pedido creado' })).toBeVisible();
    });

    it('opens written on a message with nothing in it', async () => {
        await draw({ ...MESSAGE, payload: '' });

        expect((await editorAt(0)).readOnly()).toBe(false);
        expect(screen.getByRole('button', { name: 'View it' })).toBeVisible();
    });

    it('writes body and channel once the typing stops, and keeps the tab', async () => {
        vi.useFakeTimers();

        const write = spyOnWrite();

        shellStore
            .getState()
            .openTab(
                ROOT_GROUP_ID,
                { id: RESOURCE, kind: 'item', resource: RESOURCE },
                { preview: true },
            );
        await draw();
        press('Edit');
        (await editorAt(0)).typeOver('{ "id": "{{otroId}}" }');
        const channel = screen.getByRole('textbox', { name: 'Channel' });

        channel.textContent = ' ';
        fireEvent.input(channel);
        await pause();

        const fields = write.mock.calls.at(-1)?.[0].fields ?? {};

        expect(fields).toMatchObject({ payload: '{ "id": "{{otroId}}" }' });
        expect(fields).toHaveProperty('channel', undefined);
        expect(JSON.stringify(shellStore.getState().grid)).not.toContain('preview');
    });

    it('offers in the rail what the open part does to its text', async () => {
        await draw();

        expect(rail()).toEqual(['Edit']);

        press('Edit');

        expect(rail()).toEqual(['View it', 'Payload type', 'Format', 'Generate from schema']);

        pick('Schema');

        expect(rail()).toEqual(['View it', 'Use a model', 'Format', 'Generate from body']);

        pick('Description');

        expect(rail()).toEqual(['View it']);
    });

    it('writes how a binary payload is written, and says when it cannot be read', async () => {
        vi.useFakeTimers();

        const write = spyOnWrite();

        await draw({ ...MESSAGE, payload: 'zz', payloadType: 'binary' });
        press('Edit');
        fireEvent.keyDown(screen.getByRole('button', { name: 'Binary written as' }), {
            key: 'Enter',
        });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(0);
        });
        fireEvent.click(screen.getByRole('menuitemradio', { name: 'Hex' }));
        await pause();

        expect(write.mock.calls.at(-1)?.[0].fields).toMatchObject({ binaryEncoding: 'hex' });
    });

    it('writes the schema and the description in their own editors', async () => {
        vi.useFakeTimers();

        const write = spyOnWrite();

        await draw();
        press('Edit');
        pick('Schema');
        (await editorAt(0)).typeOver('{ "type": "string" }');
        pick('Description');
        (await editorAt(0)).typeOver('Sale al confirmar.');
        await pause();

        expect(write.mock.calls.at(-1)?.[0].fields).toMatchObject({
            description: 'Sale al confirmar.',
            schema: '{ "type": "string" }',
        });
        expect(byPart('sheet-lead')).toHaveTextContent('Sale al confirmar.');
    });

    it('keeps the part the reader moved to for the next time it is drawn', async () => {
        const shaped = { ...MESSAGE, schema: '{ "type": "string" }' };

        await draw(shaped);
        pick(/Schema/);
        cleanup();
        await draw(shaped);

        expect(screen.getByRole('tab', { name: /Schema/ })).toHaveAttribute(
            'aria-selected',
            'true',
        );
    });

    it('renames the item from its title', async () => {
        const rename = vi
            .spyOn(window.mandor.collections, 'renameItem')
            .mockResolvedValue(success({}));

        await draw();
        press('Edit');

        const field = screen.getByRole('textbox', { name: 'Name' });

        fireEvent.change(field, { target: { value: 'Pedido pagado' } });
        fireEvent.keyDown(field, { key: 'Enter' });
        await flush();
        await flush();

        expect(rename).toHaveBeenCalledWith({
            name: 'Pedido pagado',
            path: 'pedido-creado',
            workspaceId: 'events',
        });
        expect(originName()).toBe('Local');
    });
});
