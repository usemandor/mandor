import { fireAndForget, shellStore } from '@mandor/shell';
import {
    BINARY_ENCODINGS,
    MESSAGE_PAYLOAD_TYPES,
    mqttMessageItemSchema,
    mqttMessagePropertiesSchema,
    parseMessagePayloadType,
    requestLineSchema,
} from '@mandor/schema';
import { z } from 'zod';

import type { MessageKind } from '../composer/composed-kind.js';
import { followItem } from '../composer/follow-item.js';
import { operationDraftOf } from '../operation-composer/operation-composer-draft.js';
import { operationComposerStore } from '../operation-composer/operation-composer-store.js';
import {
    composerEventsStore,
    MESSAGE_STORES,
    mqttComposerStore,
    socketIoComposerStore,
    stompComposerStore,
} from './composer-events-store.js';
import { EVENT_KINDS } from './event-kinds.js';

const publishSchema = z.object({
    qos: mqttMessageItemSchema.shape.qos,
    retain: mqttMessageItemSchema.shape.retain,
    properties: mqttMessagePropertiesSchema.optional(),
    receipt: z.boolean().optional(),
    headers: z.array(requestLineSchema).optional(),
});

/**
 * What a draft on the session looks like. It is the composer's own event said plainly, and a
 * file someone edited by hand only loses the one key that fails: a payload type this build does
 * not know is read the way the domain reads it, as JSON until somebody says otherwise.
 */
const draftSchema = z.object({
    dirty: z.boolean(),
    event: z.string().default(''),
    eventName: z.string(),
    eventResource: z.string(),
    payload: z.string(),
    payloadType: z.enum(MESSAGE_PAYLOAD_TYPES).or(z.string().transform(parseMessagePayloadType)),
    schema: z.string(),
    binaryEncoding: z.enum(BINARY_ENCODINGS).optional().catch(undefined),
    expectAck: z.object({ enabled: z.boolean(), timeoutMs: z.number() }).optional(),
    publish: publishSchema.optional().catch(undefined),
});

/** Where the drafts of Socket.IO and broker connections travel, beside the flat one. */
const besideSchema = z.object({
    mqtt: z.unknown().optional(),
    socketio: z.unknown().optional(),
    stomp: z.unknown().optional(),
});

/**
 * The composer of a connection is not written down anywhere in the work: the event it holds is
 * a draft, and it dies with the tab. What dies with the app is another thing — a window that is
 * closed and opened again brings every connection tab back with the event it was composing, the
 * way the session brings the tabs themselves. Closing the tab is letting the draft go: the
 * connection reopens with its composer empty, ready for the next event.
 *
 * The drafts travel on the session's `tabState`, keyed by connection id, which is the id of the
 * tab that holds the connection. A connection holds a message of one kind or another, an
 * operation, or several of them: the WebSocket message is the draft itself, and the others and
 * the operation go beside it. This module is the only writer and the only reader of those
 * keys: it lays the composers down on every change and picks them back up when a session lands.
 */
export function registerComposerDrafts(): () => void {
    let carried: Record<string, unknown> | null = null;

    const lay = (): void => {
        shellStore.getState().setTabState(draftsOf());
    };

    const layDown = [
        ...MESSAGE_STORES.map((store) => store.subscribe(lay)),
        operationComposerStore.subscribe(lay),
    ];

    const pickUp = shellStore.subscribe((state) => {
        // A session load replaces the bag whole; the drafts this module laid down come back as
        // the same reference it handed over, and picking them up again would only start a loop.
        if (state.tabState === carried) {
            return;
        }

        carried = state.tabState;

        for (const [connectionId, value] of Object.entries(state.tabState)) {
            restoreEvent('message', connectionId, value);
            const beside = besideSchema.safeParse(value).data;

            restoreEvent('socketio', connectionId, beside?.socketio);
            restoreEvent('mqtt', connectionId, beside?.mqtt);
            restoreEvent('stomp', connectionId, beside?.stomp);
            restoreOperation(connectionId, value);
        }
    });

    return () => {
        for (const stop of layDown) {
            stop();
        }

        pickUp();
    };
}

/** Puts back the message of a draft, unless the composer already holds one. */
function restoreEvent(kind: MessageKind, connectionId: string, value: unknown): void {
    const draft = draftSchema.safeParse(value);
    const { store } = EVENT_KINDS[kind];

    if (draft.success && store.getState().byConnection[connectionId] === undefined) {
        store.getState().restore(connectionId, draft.data);

        // The file may have changed while the window was closed.
        if (!draft.data.dirty) {
            fireAndForget(followItem(draft.data.eventResource));
        }
    }
}

/** Puts back the operation of a draft, unless the composer already holds one. */
function restoreOperation(connectionId: string, value: unknown): void {
    const operation = operationDraftOf(value);

    if (
        operation !== null &&
        operationComposerStore.getState().byConnection[connectionId] === undefined
    ) {
        operationComposerStore.getState().restore(connectionId, operation);

        if (!operation.dirty) {
            fireAndForget(followItem(operation.resource));
        }
    }
}

/** What one connection is holding, as one plain draft; no key at all when it holds nothing. */
function draftOf(connectionId: string): Record<string, unknown> {
    const socketio = socketIoComposerStore.getState().byConnection[connectionId];
    const mqtt = mqttComposerStore.getState().byConnection[connectionId];
    const stomp = stompComposerStore.getState().byConnection[connectionId];
    const operation = operationComposerStore.getState().byConnection[connectionId];

    return {
        ...composerEventsStore.getState().byConnection[connectionId],
        ...(socketio === undefined ? {} : { socketio: { ...socketio } }),
        ...(mqtt === undefined ? {} : { mqtt: { ...mqtt } }),
        ...(stomp === undefined ? {} : { stomp: { ...stomp } }),
        ...(operation === undefined ? {} : { operation: { ...operation } }),
    };
}

/** The bag the session carries: one draft per connection that is holding something. */
function draftsOf(): Record<string, unknown> {
    const connectionIds = new Set(
        [...MESSAGE_STORES, operationComposerStore].flatMap((store) =>
            Object.keys(store.getState().byConnection),
        ),
    );

    return Object.fromEntries(
        [...connectionIds].flatMap((connectionId) => {
            const draft = draftOf(connectionId);

            return Object.keys(draft).length === 0 ? [] : [[connectionId, draft]];
        }),
    );
}
