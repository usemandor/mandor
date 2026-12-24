import { collectionStore } from '@mandor/collections';
import type { MessagePayloadType } from '@mandor/schema';
import { useStore } from 'zustand';

import { closeComposed } from '../../../composer/close-composed.js';
import { composedKindOf } from '../../../composer/composed-kind.js';
import { composerEventsStore } from '../../../events/composer-events-store.js';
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
    const held = useStore(composerEventsStore, (state) => state.byConnection[connectionId]);
    const transport = useStore(connectionsStore, selectTransportFor(connectionId));
    const takesMessages = transport !== undefined && composedKindOf(transport) === 'message';
    const composerEvent = takesMessages ? held : undefined;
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
            closeComposed('message', connectionId);
        },
        onPayloadChange: (payload: string): void => {
            composerEventsStore.getState().setPayload(connectionId, payload);
        },
        onSchemaChange: (schema: string): void => {
            composerEventsStore.getState().setSchema(connectionId, schema);
        },
        onPayloadTypeChange: (payloadType: MessagePayloadType): void => {
            composerEventsStore.getState().setPayloadType(connectionId, payloadType);
        },
        onExpectAckChange: (enabled: boolean): void => {
            composerEventsStore.getState().setExpectAck(connectionId, enabled);
        },
    };
}
