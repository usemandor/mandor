import type { CallEnd, ConnectFailure } from '../call/call-report.js';
import type { GrpcConnection } from '../network/grpc-connection.js';
import { GrpcLink } from '../network/grpc-link.js';
import { parseGrpcUrl } from '../network/parse-grpc-url.js';

import { ChannelOpenError } from './channel-open-error.js';
import { connectLink } from './connect-link.js';

/** What a server says of a handshake it turns down, and a reset can lose. */
const SAID_BY_TLS: ReadonlySet<ConnectFailure> = new Set([
    'client-certificate',
    'client-certificate-required',
    'tls-mismatch',
]);

const TIMEOUT_MS = 3000;

/** How the connection ends when the server is heard out, or nothing when it opens. */
async function endHeardOut(connection: GrpcConnection): Promise<CallEnd | undefined> {
    const link = new GrpcLink(connection, { listensFirst: true });

    try {
        await connectLink(link, { timeoutMs: TIMEOUT_MS, signal: undefined });
    } catch (error) {
        return error instanceof ChannelOpenError ? error.end : undefined;
    }

    await link.hangUp();

    return undefined;
}

/**
 * The end to tell of a connection that was hung up on before a word of HTTP/2. Over TLS that may
 * be a certificate the server wants and a reset that lost it saying so: nothing of the call had
 * left, so the line is dialled once more, only to listen.
 */
export async function explainReset(end: CallEnd, connection: GrpcConnection): Promise<CallEnd> {
    if (end.failure !== 'unanswered' || !parseGrpcUrl(connection.url).secure) {
        return end;
    }

    const heard = await endHeardOut(connection);

    return heard?.failure !== undefined && SAID_BY_TLS.has(heard.failure) ? heard : end;
}
