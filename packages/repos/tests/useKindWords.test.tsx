import { MessagesProvider } from '@mandor/i18n';
import { CONNECTION_TRANSPORTS, type ItemKind } from '@mandor/schema';
import { renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { describe, expect, it } from 'vitest';

import { useKindWords } from '../src/hooks/useKindWords.js';

/** Every kind of item, named one by one so that a new one does not compile without its line. */
const ITEM_KINDS: Record<ItemKind, string> = {
    graphql: 'GraphQL',
    grpc: 'gRPC',
    'grpc-message': 'gRPC',
    message: 'Mensaje',
    mqtt: 'MQTT',
    operation: 'Operación',
    request: 'Request',
    socketio: 'Socket.IO',
    stomp: 'STOMP',
};

function Spanish({ children }: PropsWithChildren) {
    return <MessagesProvider preferences={{ language: 'es' }}>{children}</MessagesProvider>;
}

function word(value: string): string {
    return renderHook(useKindWords, { wrapper: Spanish }).result.current.word(value);
}

describe('what the kind a file writes is called', () => {
    it.each(Object.entries(ITEM_KINDS))('calls an item of kind %s %s', (kind, name) => {
        expect(word(kind)).toBe(name);
    });

    it.each(CONNECTION_TRANSPORTS)('has a name for a connection over %s', (transport) => {
        expect(word(transport)).not.toBe(transport);
    });

    it('leaves a kind nobody named as the file writes it', () => {
        expect(word('brand-new')).toBe('brand-new');
    });
});
