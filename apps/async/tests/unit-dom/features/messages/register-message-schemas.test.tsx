import { collectionStore, itemResource } from '@mandor/collections';
import { MESSAGE_ITEM_KIND, SOCKETIO_MESSAGE_ITEM_KIND, type CollectionNode } from '@mandor/schema';
import { originName, shellStore } from '@mandor/shell';
import { describe, expect, it } from 'vitest';

import { inboundSchemas } from '../../../../src/renderer/activity/inbound-schema.js';
import type { HeldMessage } from '../../../../src/renderer/features/messages/lib/held-message.js';
import { registerMessageSchemas } from '../../../../src/renderer/features/messages/lib/register-message-schemas.js';
import { messagesStore } from '../../../../src/renderer/features/messages/index.js';

const PEDIDO: CollectionNode = {
    kind: 'item',
    itemKind: MESSAGE_ITEM_KIND,
    name: 'Pedido creado',
    path: 'pedido-creado',
    tags: [],
};

const ORDER: CollectionNode = {
    kind: 'item',
    itemKind: SOCKETIO_MESSAGE_ITEM_KIND,
    name: 'order:created',
    path: 'order-created',
    tags: [],
};
const RENAMED: CollectionNode = {
    ...ORDER,
    name: 'Order paid',
    path: 'order-paid',
};

function register(): () => void {
    collectionStore.getState().reset();
    collectionStore.getState().setNodes([PEDIDO, ORDER, RENAMED]);
    messagesStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    held('pedido-creado', {
        kind: 'message',
        name: 'Pedido creado',
        channel: 'pedidos.creado',
        schema: '{"type": "object"}',
    });
    held('order-created', {
        kind: 'socketio',
        name: 'order:created',
        schema: '{"type": "array"}',
    });
    held('order-paid', {
        kind: 'socketio',
        name: 'Order paid',
        event: 'order:paid',
        schema: '{"type": "string"}',
    });

    return registerMessageSchemas();
}

function held(path: string, message: Partial<HeldMessage> & Pick<HeldMessage, 'kind' | 'name'>) {
    messagesStore.getState().setMessage(itemResource(originName(), 'events', path), {
        payload: '',
        payloadType: 'json',
        ...message,
    });
}

describe('the inbound schemas of the messages feature', () => {
    it.each([
        ['the channel of a WebSocket message', 'pedidos.creado', false, '{"type": "object"}'],
        ['a Socket.IO event that is the name', 'order:created', true, '{"type": "array"}'],
        ['a Socket.IO event of its own', 'order:paid', true, '{"type": "string"}'],
    ])('answers for %s', async (_case, channel, named, schema) => {
        const off = register();

        await expect(inboundSchemas()?.schemaForChannel(channel, named)).resolves.toBe(schema);

        off();
    });

    it.each([
        ['a channel read as an event', 'pedidos.creado', true],
        ['an event read as a channel', 'order:created', false],
        ['the name of a message that names another event', 'Order paid', true],
    ])('answers silence for %s', async (_case, channel, named) => {
        const off = register();

        await expect(inboundSchemas()?.schemaForChannel(channel, named)).resolves.toBeUndefined();

        off();
    });

    /** Silence is remembered until something that could answer it appears. */
    it('asks again for what had no answer once the tree changes', async () => {
        const off = register();
        const provider = inboundSchemas();

        await expect(provider?.schemaForChannel('otros', false)).resolves.toBeUndefined();

        collectionStore.getState().setNodes([PEDIDO, { ...PEDIDO, path: 'otro' }]);
        held('otro', { kind: 'message', name: 'otro', channel: 'otros', schema: '{}' });
        messagesStore.getState().forget(itemResource(originName(), 'events', 'pedido-creado'));
        held('pedido-creado', { kind: 'message', name: 'Pedido creado' });

        await expect(provider?.schemaForChannel('otros', false)).resolves.toBe('{}');

        off();
    });
});
