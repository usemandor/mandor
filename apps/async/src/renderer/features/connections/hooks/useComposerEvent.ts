import { collectionStore } from '@mandor/collections';
import type { BinaryEncoding, MessagePayloadType } from '@mandor/schema';
import { useStore } from 'zustand';

import { closeComposed } from '../../../composer/close-composed.js';
import { messageKindOf } from '../../../composer/composed-kind.js';
import type { ComposerPublish } from '../../../events/composer-events-store.js';
import { EVENT_KINDS } from '../../../events/event-kinds.js';
import { composerEventName } from '../lib/composer-event-name.js';
import { composerTrail } from '../lib/composer-trail.js';
import { selectTransportFor } from '../selectors.js';
import { connectionsStore } from '../connections-store.js';

/**
 * The event being composed by one connection: the event itself, the trail it hangs from, and
 * the three things that can happen to it.
 *
 * The panel reads the two apart nowhere else: the format, the send and the strip all follow the
 * event, and the breadcrumb is what the band above them says about where the event came from.
 * No event is no trail, and the panel says so with one page instead of two empty halves.
 *
 * A connection whose transport takes no message has none here, even while it holds one from the
 * transport it had: it is not drawn and not sent, and comes back with the transport.
 */
export function useComposerEvent(connectionId: string) {
    const transport = useStore(connectionsStore, selectTransportFor(connectionId));
    const kind = transport === undefined ? undefined : messageKindOf(transport);
    // With none to read, the store asked is beside the point: what it holds is not shown.
    const { store } = EVENT_KINDS[kind ?? 'message'];
    const held = useStore(store, (state) => state.byConnection[connectionId]);
    const composerEvent = kind === undefined ? undefined : held;
    const collectionNodes = useStore(collectionStore, (state) => state.nodes);
    const resource = composerEvent?.eventResource ?? '';
    // The name is read back from the tree every time, so a rename lands here without the
    // composer being told: what it stored is where the event is, not what it is called.
    const eventName = composerEventName(resource, composerEvent?.eventName ?? '', collectionNodes);

    return {
        composerEvent,
        crumbs:
            composerEvent === undefined ? [] : composerTrail(resource, eventName, collectionNodes),
        eventName,
        onClose: (): void => {
            closeComposed(kind ?? 'message', connectionId);
        },
        onEventChange: (name: string): void => {
            store.getState().setEvent(connectionId, name);
        },
        onPayloadChange: (payload: string): void => {
            store.getState().setPayload(connectionId, payload);
        },
        onSchemaChange: (schema: string): void => {
            store.getState().setSchema(connectionId, schema);
        },
        onPayloadTypeChange: (payloadType: MessagePayloadType): void => {
            store.getState().setPayloadType(connectionId, payloadType);
        },
        onBinaryEncodingChange: (binaryEncoding: BinaryEncoding): void => {
            store.getState().setBinaryEncoding(connectionId, binaryEncoding);
        },
        onExpectAckChange: (enabled: boolean): void => {
            store.getState().setExpectAck(connectionId, enabled);
        },
        onPublishChange: (publish: ComposerPublish): void => {
            store.getState().setPublish(connectionId, publish);
        },
    };
}
