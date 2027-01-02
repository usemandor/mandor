import type { ConnectionTransport } from '@mandor/schema';

import type { ComposedKind } from '../composer/composed-kind.js';

/** What changes on the sheet from one kind of item to another: a new kind is one more row. */
export type SheetKind = {
    emptyHint: 'noConnectionMessage' | 'noConnectionOperation';
    openHeading: 'openMessage' | 'openOperation';
    /** The transport the item is written for: its mark, its name and the connection offered. */
    transport: ConnectionTransport;
    typeName: 'messageType' | 'operationType';
};

export const SHEET_KINDS: Readonly<Record<ComposedKind, SheetKind>> = {
    message: {
        emptyHint: 'noConnectionMessage',
        openHeading: 'openMessage',
        transport: 'websocket',
        typeName: 'messageType',
    },
    socketio: {
        emptyHint: 'noConnectionMessage',
        openHeading: 'openMessage',
        transport: 'socketio',
        typeName: 'messageType',
    },
    mqtt: {
        emptyHint: 'noConnectionMessage',
        openHeading: 'openMessage',
        transport: 'mqtt',
        typeName: 'messageType',
    },
    stomp: {
        emptyHint: 'noConnectionMessage',
        openHeading: 'openMessage',
        transport: 'stomp',
        typeName: 'messageType',
    },
    'grpc-message': {
        emptyHint: 'noConnectionMessage',
        openHeading: 'openMessage',
        transport: 'grpc',
        typeName: 'messageType',
    },
    operation: {
        emptyHint: 'noConnectionOperation',
        openHeading: 'openOperation',
        transport: 'graphql',
        typeName: 'operationType',
    },
};
