/** The code of "Packet too large": what the client says of what it will not read. */
export const TOO_LARGE = 149;

/** A DISCONNECT with nothing to report: the broker drops the will. */
export const DISCONNECT = Buffer.from([0xe0, 0x00]);

/** The one an MQTT 5 broker is told why with. */
export const DISCONNECT_TOO_LARGE = Buffer.from([0xe0, 0x01, TOO_LARGE]);

/** How long a broker may take to hang up after the goodbye before the line is cut. */
export const FAREWELL_MS = 2_000;
