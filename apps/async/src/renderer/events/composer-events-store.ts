import type {
    BinaryEncoding,
    MessagePayloadType,
    MqttMessageProperties,
    RequestLine,
} from '@mandor/schema';
import { movedResource, scopeToOrigin } from '@mandor/shell';
import { createStore } from 'zustand';

import { type ByConnection, withComposer } from '../composer/by-connection.js';
import { composerActions } from '../composer/composer-actions.js';

/** How a broker is to deliver a message: MQTT says the first three, STOMP the rest. */
export type ComposerPublish = {
    qos?: 0 | 1 | 2 | undefined;
    retain?: boolean | undefined;
    properties?: MqttMessageProperties | undefined;
    /** Whether the broker is asked to say it took it; absent asks. */
    receipt?: boolean | undefined;
    headers?: RequestLine[] | undefined;
};

/** The event one connection's composer is holding, and whether it still differs from the file. */
export type ComposerEvent = {
    dirty: boolean;
    /** The event it is emitted as, when it is not the name; empty on a transport without events. */
    event: string;
    eventName: string;
    eventResource: string;
    payload: string;
    payloadType: MessagePayloadType;
    /** How a binary payload is written; nothing said is plain text. */
    binaryEncoding?: BinaryEncoding | undefined;
    /** The JSON Schema the event carries, edited beside the payload and saved with it. */
    schema: string;
    /** Whether an emission of this event waits for the ack of the server, and for how long.
     * Free text holds no file, and with it no wait of its own. */
    expectAck?: { enabled: boolean; timeoutMs: number } | undefined;
    /** On a broker connection `event` is where it goes, and this is how it is delivered. */
    publish?: ComposerPublish | undefined;
};

type State = {
    byConnection: ByConnection<ComposerEvent>;
    clear: (connectionId: string) => void;
    markSaved: (connectionId: string, written: ComposerEvent) => void;
    moveEvent: (from: string, to: string) => void;
    /** Puts back the draft a composer was closed with, dirty flag included. */
    restore: (connectionId: string, event: ComposerEvent) => void;
    reset: () => void;
    select: (connectionId: string, event: Omit<ComposerEvent, 'dirty'>) => void;
    setEvent: (connectionId: string, name: string) => void;
    setPayload: (connectionId: string, payload: string) => void;
    setSchema: (connectionId: string, schema: string) => void;
    setPayloadType: (connectionId: string, payloadType: MessagePayloadType) => void;
    setBinaryEncoding: (connectionId: string, binaryEncoding: BinaryEncoding) => void;
    setExpectAck: (connectionId: string, enabled: boolean) => void;
    setPublish: (connectionId: string, part: ComposerPublish) => void;
};

function withEvent(
    state: State,
    connectionId: string,
    change: (event: ComposerEvent) => ComposerEvent,
): ByConnection<ComposerEvent> {
    const event = state.byConnection[connectionId];

    // An empty resource is the composer's free text: a draft with no file behind it yet. Its
    // format is the same default the schema writes into every event file.
    const fallback: ComposerEvent = {
        dirty: false,
        event: '',
        eventName: '',
        eventResource: '',
        payload: '',
        payloadType: 'json',
        schema: '',
    };

    return withComposer(state.byConnection, connectionId, change(event ?? fallback));
}

/**
 * What each open connection's composer holds. The connection tab owns the composer, and the
 * event it composes is a file of the collection: typing leaves the two different until a save
 * puts them back together.
 */
function createComposerEventsStore() {
    return scopeToOrigin(
        createStore<State>()((set) => ({
            ...composerActions<ComposerEvent>(set),
            /**
             * Follows a file that was renamed or filed elsewhere while a composer held it. The free
             * text of a composer with no file behind it has no address to follow, and is left alone.
             */
            moveEvent: (from, to) => {
                set((state) => ({
                    byConnection: Object.fromEntries(
                        Object.entries(state.byConnection).map(([connectionId, event]) => [
                            connectionId,
                            event === undefined || event.eventResource === ''
                                ? event
                                : {
                                      ...event,
                                      eventResource: movedResource(event.eventResource, from, to),
                                  },
                        ]),
                    ),
                }));
            },
            select: (connectionId, event) => {
                set((state) => ({
                    byConnection: withComposer(state.byConnection, connectionId, {
                        ...event,
                        dirty: false,
                    }),
                }));
            },
            setEvent: (connectionId, name) => {
                set((state) => ({
                    byConnection: withEvent(state, connectionId, (event) => ({
                        ...event,
                        dirty: true,
                        event: name,
                    })),
                }));
            },
            setPayload: (connectionId, payload) => {
                set((state) => ({
                    byConnection: withEvent(state, connectionId, (event) => ({
                        ...event,
                        dirty: true,
                        payload,
                    })),
                }));
            },
            setSchema: (connectionId, schema) => {
                set((state) => ({
                    byConnection: withEvent(state, connectionId, (event) => ({
                        ...event,
                        dirty: true,
                        schema,
                    })),
                }));
            },
            setPayloadType: (connectionId, payloadType) => {
                set((state) => ({
                    byConnection: withEvent(state, connectionId, (event) => ({
                        ...event,
                        dirty: true,
                        payloadType,
                    })),
                }));
            },
            setBinaryEncoding: (connectionId, binaryEncoding) => {
                set((state) => ({
                    byConnection: withEvent(state, connectionId, (event) => ({
                        ...event,
                        dirty: true,
                        binaryEncoding,
                    })),
                }));
            },
            setExpectAck: (connectionId, enabled) => {
                set((state) => ({
                    byConnection: withEvent(state, connectionId, (event) => ({
                        ...event,
                        dirty: true,
                        expectAck: { enabled, timeoutMs: event.expectAck?.timeoutMs ?? 10_000 },
                    })),
                }));
            },
            setPublish: (connectionId, part) => {
                set((state) => ({
                    byConnection: withEvent(state, connectionId, (event) => ({
                        ...event,
                        dirty: true,
                        publish: { ...event.publish, ...part },
                    })),
                }));
            },
        })),
    );
}

/** The messages the WebSocket connections hold. */
export const composerEventsStore = createComposerEventsStore();

/**
 * The same for the Socket.IO connections, apart from those: a connection that changes transport
 * finds what it held in the one it had when it goes back to it.
 */
export const socketIoComposerStore = createComposerEventsStore();

/** And for the MQTT ones, whose event is a topic. */
export const mqttComposerStore = createComposerEventsStore();

/** And for the STOMP ones, whose event is a destination. */
export const stompComposerStore = createComposerEventsStore();

/** And for the gRPC ones, whose event is the method a call goes to. */
export const grpcComposerStore = createComposerEventsStore();

/** Every store of messages: what follows, clears or saves a draft goes over them all. */
export const MESSAGE_STORES = [
    composerEventsStore,
    socketIoComposerStore,
    mqttComposerStore,
    stompComposerStore,
    grpcComposerStore,
] as const;
