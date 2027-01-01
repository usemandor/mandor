/** The bytes under a STOMP connection, whether a websocket or a bare socket carries them. */
export type StompLine = {
    /**
     * Writes a whole frame, or a beat. A line that no longer takes bytes drops it; `unsent` is
     * called when it went with the bytes still on this side.
     */
    write: (bytes: Uint8Array, unsent?: () => void) => void;
    /** Whether bytes written now are taken. */
    writable: () => boolean;
    /**
     * Asks whether the other end is still there, and drops the line if it is not; a line whose
     * carrier has no way to ask has none.
     */
    check?: () => void;
    /** How many bytes the line has brought so far. */
    received: () => number;
    /** Ends it politely; `onClose` follows. */
    close: () => void;
    /** Cuts it at once, also while it is being dialled; `onClose` follows. */
    drop: () => void;
    /** Cuts it, and nothing is reported after. */
    dispose: () => void;
};

export type StompLineEvents = {
    onOpen: () => void;
    onBytes: (chunk: Uint8Array) => void;
    onError: (error: Error) => void;
    onClose: (code: number, reason: string) => void;
};
