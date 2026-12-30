import { CollectionSidebar, collectionStore, itemLeaf } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { MESSAGE_ITEM_KIND, SOCKETIO_MESSAGE_ITEM_KIND, type CollectionNode } from '@mandor/schema';
import { selectGroupOfTab, shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    SocketIoGlyph,
    WebSocketGlyph,
} from '../../../../src/renderer/features/messages/components/mark/MessageGlyphs.js';
import { MessageItemKinds } from '../../../../src/renderer/features/messages/index.js';
import { AppProviders } from '../../support/app-providers.js';

function message(path: string, name: string): Extract<CollectionNode, { kind: 'item' }> {
    return { kind: 'item', itemKind: MESSAGE_ITEM_KIND, name, path, tags: [] };
}

const TWO_MESSAGES: CollectionNode[] = [
    message('pedido-creado', 'Pedido creado'),
    message('pedido-pagado', 'Pedido pagado'),
];

let unregister: () => void = () => undefined;

beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success(TWO_MESSAGES));
    collectionStore.getState().reset();
    collectionStore.getState().setNodes(TWO_MESSAGES);
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    unregister = render(<MessageItemKinds />, { wrapper: AppProviders }).unmount;
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();

    unregister();
    unregister = () => undefined;
    collectionStore.getState().reset();
    shellStore.getState().reset();
});

describe('the message leaf in the collection', () => {
    it('draws one row per message of the workspace', async () => {
        render(<CollectionSidebar />, { wrapper: AppProviders });

        expect(await screen.findByRole('treeitem', { name: 'Pedido creado' })).toBeInTheDocument();
        expect(screen.getByRole('treeitem', { name: 'Pedido pagado' })).toBeInTheDocument();
    });

    /** The icon is the registry's answer: the row only asks the leaf what a message looks like. */
    it.each([
        [MESSAGE_ITEM_KIND, WebSocketGlyph, 'websocket', 'messages:websocketMessage'],
        [SOCKETIO_MESSAGE_ITEM_KIND, SocketIoGlyph, 'socketio', 'messages:socketioMessage'],
    ])('wears on a %s the mark of its connection', (kind, Glyph, transport, newLabel) => {
        const { container } = render(<Glyph size="sm" />);

        expect(itemLeaf(kind)?.component).toBe(Glyph);
        expect(itemLeaf(kind)?.newLabel).toBe(newLabel);
        expect(container.firstChild).toHaveAttribute('data-transport', transport);
    });

    it.each([
        [MESSAGE_ITEM_KIND, 'websocket', 'WebSocket'],
        [SOCKETIO_MESSAGE_ITEM_KIND, 'socketio', 'Socket.IO'],
    ])(
        'wears on a %s the server sends the mark of what comes in',
        async (kind, transport, name) => {
            const nodes: CollectionNode[] = [
                { ...message('enviado', 'Enviado'), direction: 'incoming', itemKind: kind },
                { ...message('crear', 'Crear'), itemKind: kind },
            ];

            vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success(nodes));
            collectionStore.getState().setNodes(nodes);
            render(<CollectionSidebar />, { wrapper: AppProviders });

            const comes = await screen.findByRole('treeitem', { name: /Enviado/u });
            const goes = screen.getByRole('treeitem', { name: 'Crear' });

            expect(
                within(comes).getByRole('img', { name: `Sent by the server over ${name}` }),
            ).toHaveClass('text-text-iris');
            expect(comes.querySelector('[data-part="message-glyph"]')).toBeNull();
            expect(goes.querySelector('[data-part="message-glyph"]')).toHaveAttribute(
                'data-transport',
                transport,
            );
            expect(within(goes).queryByRole('img')).toBeNull();
        },
    );

    it('opens a tab of the item when the row is picked', async () => {
        render(<CollectionSidebar />, { wrapper: AppProviders });

        fireEvent.click(await screen.findByRole('treeitem', { name: 'Pedido creado' }));

        expect(selectGroupOfTab(shellStore.getState(), 'item-events-pedido-creado')).not.toBeNull();
    });
});
