import { collectionStore } from '@mandor/collections';
import { createMessageItem } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { byPart } from '@mandor/ui/testing';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageSheet } from '../../../../../../src/renderer/features/messages/components/sheet/MessageSheet.js';
import type { HeldMessage } from '../../../../../../src/renderer/features/messages/lib/held-message.js';
import { messagesStore } from '../../../../../../src/renderer/features/messages/messages-store.js';
import { drawItem } from '../../../../sheet/draw-item.js';

const RESOURCE = 'mandor://local/events/item/pedidos/pedido-creado';

const SCHEMA = JSON.stringify({
    properties: {
        id: { type: 'integer', description: 'The order' },
        total: { type: 'number' },
    },
    required: ['id'],
});

const PLAIN: HeldMessage = {
    ...createMessageItem({ name: 'Pedido creado', payload: '{ "id": 1 }', payloadType: 'json' }),
    kind: 'message',
};

const FULL: HeldMessage = {
    ...PLAIN,
    channel: 'pedidos',
    description: 'Sale al **confirmar** un pedido.\n\n## Detalle\n\nSe repite si falla.',
    schema: SCHEMA,
};

function draw(message: HeldMessage): void {
    messagesStore.getState().setMessage(RESOURCE, message);
    drawItem(RESOURCE, <MessageSheet />);
}

function parts(): string[] {
    return screen.getAllByRole('tab').map((tab) => tab.textContent);
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    messagesStore.getState().reset();
    collectionStore.getState().setNodes([
        {
            kind: 'collection',
            name: 'Pedidos',
            path: 'pedidos',
            children: [
                {
                    itemKind: 'message',
                    kind: 'item',
                    name: 'Pedido creado',
                    path: 'pedidos/pedido-creado',
                    tags: [],
                },
            ],
        },
    ]);
});

afterEach(() => {
    cleanup();
    Reflect.deleteProperty(navigator, 'clipboard');
    messagesStore.getState().reset();
    shellStore.getState().reset();
});

describe('the sheet of a message (SheetPage, SheetHeader, SheetName, SheetOrigin, SheetLead)', () => {
    it('heads itself with the name, what it is, its collection and its channel', () => {
        draw(FULL);

        expect(screen.getByRole('article', { name: 'Pedido creado' })).toBeVisible();
        expect(screen.getByRole('heading', { name: 'Pedido creado' })).toBeVisible();
        expect(byPart('sheet-origin')).toHaveTextContent('WebSocket message');
        expect(byPart('sheet-origin')).toHaveTextContent('Pedidos');
        expect(byPart('sheet-origin')).toHaveTextContent('channel pedidos');
    });

    it('heads a message the server sends with the mark of what comes in', () => {
        messagesStore.getState().setMessage(RESOURCE, FULL);
        drawItem(RESOURCE, <MessageSheet />, 'incoming');

        expect(
            within(byPart('sheet-header')).getByRole('img', {
                name: 'Sent by the server over WebSocket',
            }),
        ).toHaveClass('text-text-iris');
        expect(byPart('sheet-header').querySelector('[data-part="transport-logo"]')).toBeNull();
    });

    it('puts the first paragraph under the name and the rest in a part of its own', () => {
        draw(FULL);

        expect(byPart('sheet-lead')).toHaveTextContent('Sale al confirmar un pedido.');
        expect(byPart('sheet-lead')).not.toHaveTextContent('Se repite');

        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Description' }));

        expect(byPart('sheet-description')).toHaveTextContent('Se repite si falla.');
    });

    // Its parts: SheetParts, SheetStrip, DescriptionTab, SheetDescription, SheetSchema,
    // SheetFields, SheetCode and SheetFormat.
    it('opens on the section last picked in a sheet of a message, and on the message without it', () => {
        shellStore.setState({ lastSections: { message: 'schema' } });
        draw(FULL);

        expect(screen.getByRole('tab', { name: 'Schema', selected: true })).toBeVisible();

        cleanup();
        shellStore.getState().reset();
        shellStore.setState({ lastSections: { message: 'schema' } });
        draw({ ...FULL, schema: undefined });

        expect(screen.getByRole('tab', { name: 'Message', selected: true })).toBeVisible();
        expect(shellStore.getState().lastSections).toEqual({ message: 'schema' });
    });

    it('opens on the message, read and not written', async () => {
        draw(FULL);

        expect(parts()).toEqual(['Description', 'Schema', 'Message']);
        expect(screen.getByRole('tab', { name: 'Schema' })).toHaveAttribute('data-filled');
        expect(screen.getByRole('tab', { name: 'Message' })).toHaveAttribute(
            'aria-selected',
            'true',
        );
        expect((await editorAt(0)).text()).toBe('{ "id": 1 }');
        expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    });

    it('offers no part for what the message lacks, and no lead', () => {
        draw(PLAIN);

        expect(parts()).toEqual(['Message']);
        expect(screen.queryByText('channel', { exact: false })).toBeNull();
        expect(document.querySelector('[data-part="sheet-lead"]')).toBeNull();
    });

    it('tabulates the fields of the schema, with the one it requires', () => {
        draw(FULL);
        fireEvent.mouseDown(screen.getByRole('tab', { name: /Schema/ }));

        const rows = within(screen.getByRole('list', { name: 'Schema fields' })).getAllByRole(
            'listitem',
        );

        expect(rows).toHaveLength(2);
        expect(rows[0]).toHaveTextContent('idintegerrequiredThe order');
        expect(rows[1]).toHaveTextContent('totalnumber');
        expect(rows[1]).not.toHaveTextContent('required');
    });

    it('shows a schema that declares no fields as the text it is, with no count', async () => {
        draw({ ...PLAIN, schema: '{ "type": "string" }' });
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Schema' }));

        expect(screen.queryByRole('list', { name: 'Schema fields' })).toBeNull();
        expect((await editorAt(0)).text()).toBe('{ "type": "string" }');
    });

    it('says what the payload is written in and copies it, only beside the message', () => {
        const writeText = vi.fn(() => Promise.resolve());

        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
        draw(FULL);

        expect(byPart('sheet-format')).toHaveTextContent('JSON');

        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));

        expect(writeText).toHaveBeenCalledWith('{ "id": 1 }');

        fireEvent.mouseDown(screen.getByRole('tab', { name: /Schema/ }));

        expect(document.querySelector('[data-part="sheet-format"]')).toBeNull();
    });

    /** The room of the parts comes from what the item holds, never from the part that is open. */
    it('asks the same room whichever part is open', () => {
        draw(FULL);

        const room = byPart('sheet-parts');
        const asked = [room.getAttribute('data-lines'), room.getAttribute('data-rows')];

        fireEvent.mouseDown(screen.getByRole('tab', { name: /Schema/ }));

        expect(asked).toEqual(['1', '2']);
        expect([room.getAttribute('data-lines'), room.getAttribute('data-rows')]).toEqual(asked);
    });

    it('draws nothing while the message is not there', () => {
        vi.spyOn(window.mandor.collections, 'readItem').mockReturnValue(
            new Promise(() => undefined),
        );

        drawItem(RESOURCE, <MessageSheet />);

        expect(screen.queryByRole('article')).toBeNull();
    });
});
