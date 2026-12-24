import type { ErrorCode } from '@mandor/ipc';
import type { ConnectionTransport, GraphqlBlock } from '@mandor/schema';

/** A connection a frame can leave through, as whoever wrote the frame needs to see it. */
export type OutboundTarget = {
    id: string;
    name: string;
    /** Where it dials, as written. */
    url: string;
    /** Whether the socket is live. A connection that is not gets opened before the frame goes. */
    live: boolean;
    /** What it resolves against: the environment of the connection, or none. */
    environmentId: string | null;
    /** How it talks: only a GraphQL connection takes an operation, and any other a raw frame. */
    transport: ConnectionTransport;
};

/** One frame on its way out: the template as it was written, and what it was written in. */
export type OutboundFrame = {
    template: string;
    /** The event it is emitted as; a transport without named events leaves it out. */
    event: string;
    /** The collection item this came from, so the timeline can name it. */
    origin: string;
    /** Where that item sits in the collection, so main resolves it with its folders. */
    itemPath: string | null;
    /**
     * The schema the payload promises to meet, when it carries one. Main is who checks the
     * frame it resolved, and the timeline mark is that answer.
     */
    schema?: string | undefined;
    /** The payload was written as JSON, so a transport of typed arguments sends its value. */
    asJson?: boolean | undefined;
};

/** One GraphQL operation on its way out: the block as it was written, and what wrote it. */
export type OutboundOperation = {
    block: GraphqlBlock;
    /** The collection item this came from, or none for an operation written in the composer. */
    origin: string | null;
    itemPath: string | null;
    /** The name the server will know it by: the window picks it, so it can stop it later. */
    operationId: string;
};

/**
 * How a frame reaches a socket without the feature that wrote it knowing what a socket is.
 * Connections registers the port and messages consumes it: two features of Async, and neither
 * imports the other. The apps never import each other either, so Sync has no way to put a port
 * here; a request that sends has its own way out inside Sync.
 */
export type OutboundPort = {
    /** Every connection of the workspace, the live ones first. */
    targets: () => OutboundTarget[];
    /** Brings the connection to the window in a tab of its own, as the sidebar opens it. */
    open: (targetId: string) => void;
    /** Calls back whenever the answer of `targets` may have changed, until the call it returns. */
    subscribe: (listener: () => void) => () => void;
    /** Sends the frame, opening the connection first when it is not live. */
    send: (targetId: string, frame: OutboundFrame) => Promise<void>;
    /**
     * Starts the operation, opening the connection first when it is not live. Says whether it
     * started: a refusal is already told on the connection.
     */
    startOperation: (targetId: string, operation: OutboundOperation) => Promise<boolean>;
    /**
     * Makes a connection of the transport, opened in the window the way the sidebar opens one.
     * Answers nothing when it could not be made, after telling the code.
     */
    createTarget: (
        transport: ConnectionTransport,
        name: string,
        notify: (code: ErrorCode) => void,
    ) => Promise<OutboundTarget | null>;
};
