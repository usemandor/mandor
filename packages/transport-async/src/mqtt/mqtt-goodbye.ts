/** The code of "Packet too large": what the client says of what it will not read. */
export const TOO_LARGE = 149;

/** A DISCONNECT with nothing to report: the broker drops the will. */
export const DISCONNECT = Buffer.from([0xe0, 0x00]);

/** The one an MQTT 5 broker is told why with. */
export const DISCONNECT_TOO_LARGE = Buffer.from([0xe0, 0x01, TOO_LARGE]);

/**
 * How long the line stays whole after the goodbye, so the broker reads it and hangs up itself. A
 * broker that reads the goodbye and the close of a websocket in one go can miss the first, and
 * publishes the will of a client that left politely.
 */
export const HEARD_MS = 250;

/** How long a broker may take to hang up after the goodbye before the line is cut. */
export const FAREWELL_MS = 2_000;
