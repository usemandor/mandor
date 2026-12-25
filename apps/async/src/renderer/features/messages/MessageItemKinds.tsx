import { ItemBody, ItemKind, ItemMark } from '@mandor/collections';
import type { IconComponent } from '@mandor/icons';
import { useFailureToast } from '@mandor/shell';
import { Card } from '@mandor/ui';

import type { MessageKind } from '../../composer/composed-kind.js';
import { openEventInComposer } from '../../events/open-event-in-composer.js';
import { SocketIoGlyph, WebSocketGlyph } from './components/mark/MessageGlyphs.js';
import { MessageSheet } from './components/sheet/MessageSheet.js';
import { messagesStore } from './messages-store.js';

/**
 * What Async knows that the collection does not: an item of either kind of message is drawn by
 * this feature. The package never names a kind, so Sync declares its own and neither sees the
 * other.
 */
export function MessageItemKinds() {
    return (
        <>
            <MessageKindDeclaration
                glyph={WebSocketGlyph}
                kind="message"
                newLabel="messages:newMessage"
            />
            <MessageKindDeclaration
                glyph={SocketIoGlyph}
                kind="socketio"
                newLabel="messages:newSocketIoMessage"
            />
        </>
    );
}

type MessageKindDeclarationProps = {
    /** What its row, its tab and the entry that makes one wear. */
    glyph: IconComponent;
    kind: MessageKind;
    newLabel: string;
};

/**
 * Choosing a message mounts it on an open connection that sends its kind, and only when none
 * takes it does it fall through to a tab of its own.
 */
function MessageKindDeclaration({ glyph: Glyph, kind, newLabel }: MessageKindDeclarationProps) {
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
                <Glyph size="sm" />
            </ItemMark>
        </ItemKind>
    );
}
