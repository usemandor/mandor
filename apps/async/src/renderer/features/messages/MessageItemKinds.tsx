import { ItemBody, ItemKind, ItemMark } from '@mandor/collections';
import type { IconComponent } from '@mandor/icons';
import type { ConnectionTransport } from '@mandor/schema';
import { useFailureToast } from '@mandor/shell';
import { Card } from '@mandor/ui';

import type { MessageKind } from '../../composer/composed-kind.js';
import { openEventInComposer } from '../../events/open-event-in-composer.js';
import {
    GrpcGlyph,
    MqttGlyph,
    SocketIoGlyph,
    StompGlyph,
    WebSocketGlyph,
} from './components/mark/MessageGlyphs.js';
import { MessageMark } from './components/mark/MessageMark.js';
import { MessageSheet } from './components/sheet/MessageSheet.js';
import { messagesStore } from './messages-store.js';

/**
 * What Async knows that the collection does not: an item of any kind of message is drawn by
 * this feature. The package never names a kind, so Sync declares its own and neither sees the
 * other.
 */
export function MessageItemKinds() {
    return (
        <>
            <MessageKindDeclaration
                glyph={WebSocketGlyph}
                kind="message"
                newLabel="messages:websocketMessage"
                transport="websocket"
            />
            <MessageKindDeclaration
                glyph={SocketIoGlyph}
                kind="socketio"
                newLabel="messages:socketioMessage"
                transport="socketio"
            />
            <MessageKindDeclaration
                glyph={MqttGlyph}
                kind="mqtt"
                newLabel="messages:mqttMessage"
                transport="mqtt"
            />
            <MessageKindDeclaration
                glyph={StompGlyph}
                kind="stomp"
                newLabel="messages:stompMessage"
                transport="stomp"
            />
            <MessageKindDeclaration
                glyph={GrpcGlyph}
                kind="grpc-message"
                newLabel="messages:grpcMessage"
                transport="grpc"
            />
        </>
    );
}

type MessageKindDeclarationProps = {
    /** What the entry that makes one wears, and its row and its tab unless it comes in. */
    glyph: IconComponent;
    kind: MessageKind;
    newLabel: string;
    transport: ConnectionTransport;
};

/**
 * Choosing a message mounts it on an open connection that sends its kind, and only when none
 * takes it does it fall through to a tab of its own.
 */
function MessageKindDeclaration({
    glyph: Glyph,
    kind,
    newLabel,
    transport,
}: MessageKindDeclarationProps) {
    const notifyFailure = useFailureToast();

    return (
        <ItemKind
            component={Glyph}
            kind={kind}
            newLabel={newLabel}
            open={(resource) => openEventInComposer(kind, resource, notifyFailure)}
            release={(resource) => {
                messagesStore.getState().forget(resource);
            }}
        >
            <ItemBody>
                <Card>
                    <MessageSheet />
                </Card>
            </ItemBody>
            <ItemMark>
                <MessageMark transport={transport}>
                    <Glyph size="md" />
                </MessageMark>
            </ItemMark>
        </ItemKind>
    );
}
