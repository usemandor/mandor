import { type Connection, scanTemplate, type Variable } from '@mandor/schema';

import type { InteropServer } from '../ir/interop-document.js';
import { tellableValueOf, templatedUrlOf } from './templated-url.js';

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//iu;

/**
 * One connection, one server, its address told with the values its own environment gives it. The
 * transport answers for the protocol: Socket.IO dials http(s) and says `socket.io`, a websocket
 * dials the scheme its address carries.
 */
export function serverOfConnection(
    connection: Connection,
    variables: readonly Variable[],
    security: string[] = [],
): InteropServer {
    const address = addressOf(connection.url, variables);

    return {
        name: connection.name,
        ...descriptionOf(connection),
        ...templatedUrlOf(address, variables),
        protocol: protocolOf(connection.transport, address),
        security,
        extras: {},
    };
}

/**
 * The address with its scheme in sight. One that opens with a variable (`{{baseUrl}}/ws`,
 * `{{scheme}}://a.test`) takes its scheme from the value, and a document says the protocol and
 * the host apart: with the variable left in place, the scheme would be read twice, or not at all.
 */
function addressOf(url: string, variables: readonly Variable[]): string {
    const [opening] = scanTemplate(url);

    if (opening?.kind !== 'variable') {
        return url;
    }

    const value = tellableValueOf(opening.name, variables) ?? '';
    const written = url.replace(`{{${opening.name}}}`, () => value);

    return SCHEME.test(written) ? written : url;
}

function descriptionOf({ description = '' }: Connection): Pick<InteropServer, 'description'> {
    return description.trim() === '' ? {} : { description };
}

function protocolOf(transport: string, url: string): string {
    if (transport === 'socketio') {
        return 'socket.io';
    }

    return url.startsWith('wss:') ? 'wss' : 'ws';
}
