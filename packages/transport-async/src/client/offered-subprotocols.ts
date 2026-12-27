/** The header that names subprotocols, whatever the case it was written in. */
const PROTOCOL_HEADER = 'sec-websocket-protocol';

export type SubprotocolOffer = {
    /** The headers of the connection, the subprotocol one gone. */
    headers: Record<string, string> | undefined;
    subprotocols: string[];
};

/**
 * What the handshake offers: the subprotocols of the connection and those written as its header,
 * each once. `ws` reads the offer from its own argument alone, so left as a header the server's
 * choice fails as one nobody asked for, and it refuses a repeated one.
 */
export function offerOf(
    headers: Record<string, string> | undefined,
    own: readonly string[] = [],
): SubprotocolOffer {
    const entries = Object.entries(headers ?? {});
    const written = entries.filter(([name]) => name.toLowerCase() === PROTOCOL_HEADER);
    const fromHeader = written
        .flatMap(([, value]) => value.split(','))
        .map((each) => each.trim())
        .filter((each) => each !== '');
    const rest = entries.filter(([name]) => name.toLowerCase() !== PROTOCOL_HEADER);

    return {
        headers: headers === undefined ? undefined : Object.fromEntries(rest),
        subprotocols: [...new Set([...own, ...fromHeader])],
    };
}
