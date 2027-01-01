import { type ConcreteAuth, type Connection, hasOwnScripts } from '@mandor/schema';

import { connectionAuthOf } from './auths-of-workspace.js';
import { holdsHandshakeValue } from './connection-beside-settings.js';
import type { OutlineLoss } from './outline-kind.js';
import { speaksScheme } from './security-of-auth.js';
import { detailLossesOf, lostDetailsOf } from './unkept-details.js';
import type { LevelNote, LostOfConnection, UnkeptLevels } from './unkept-parts.js';
import type { WorkspaceData } from './workspace-data.js';

const CONNECTION_DETAILS = ['auth', 'credentials', 'dialing'] as const;

type ConnectionDetail = keyof LostOfConnection;

/** A connection and the auth it dials with, its own or the one of its workspace. */
type Dialed = { connection: Connection; auth: ConcreteAuth | undefined };

/** The fields of each auth that are a credential: what the person has and a document never says. */
const CREDENTIALS: Readonly<Record<ConcreteAuth['type'], readonly string[]>> = {
    none: [],
    basic: ['username', 'password'],
    bearer: ['token'],
    apikey: ['value'],
    digest: ['username', 'password'],
    awsv4: ['accessKeyId', 'secretAccessKey', 'sessionToken'],
    'oauth2-client-credentials': ['clientId', 'clientSecret'],
    'oauth2-code-pkce': ['clientId', 'clientSecret'],
};

/** Whether the document has no scheme for the auth chosen: then none of it leaves. */
function isUnsaidAuth(auth: ConcreteAuth | undefined): boolean {
    return auth !== undefined && auth.type !== 'none' && !speaksScheme(auth);
}

function holdsCredential(auth: ConcreteAuth): boolean {
    const held: Record<string, unknown> = auth;

    return CREDENTIALS[auth.type].some((field) => (held[field] ?? '') !== '');
}

/** One test per detail: whether the connection holds it. */
const HOLDS: Readonly<Record<ConnectionDetail, (dialed: Dialed) => boolean>> = {
    auth: ({ auth }) => isUnsaidAuth(auth),
    // An auth that does not leave at all is said once, above.
    credentials: ({ connection, auth }) =>
        (auth !== undefined && !isUnsaidAuth(auth) && holdsCredential(auth)) ||
        holdsHandshakeValue(connection.socketio),
    dialing: ({ connection }) => {
        const { autoConnect, handshake, keepalive, retry } = connection;
        const written = [handshake, keepalive, retry].some(
            (options) => Object.keys(options ?? {}).length > 0,
        );

        return autoConnect === true || written || saysCertificate(connection);
    },
};

/** Whether the connection decides if the certificate of its server is checked, whatever its transport. */
function saysCertificate({ mqtt, socketio, sse, stomp, websocket }: Connection): boolean {
    return [mqtt, socketio, sse, stomp, websocket].some(
        (options) => options?.verifyCertificate !== undefined,
    );
}

function connectionLossesOf(dialed: Dialed, lost: LostOfConnection = {}): OutlineLoss[] {
    return CONNECTION_DETAILS.filter((detail) => HOLDS[detail](dialed)).flatMap(
        (detail) => lost[detail] ?? [],
    );
}

/** The scripts of a connection: no format but Mandor's own has a place for them. */
function connectionScriptsLossOf(
    held: Record<string, unknown> | undefined,
    { writesScripts }: UnkeptLevels,
): OutlineLoss[] {
    return writesScripts !== undefined && hasOwnScripts(held) ? ['scriptsNotCarried'] : [];
}

/** Whether the connection holds a setting beside its address, rows and auth. */
function holdsSettings(connection: Connection): boolean {
    const { autoConnect, handshake, keepalive, retry, sse, stomp, websocket } = connection;
    const held = [
        autoConnect,
        handshake,
        keepalive,
        retry,
        sse?.maximumMessageSizeKiB,
        websocket?.maximumMessageSizeKiB,
        stomp?.maximumMessageSizeKiB,
        connection.environmentId,
    ].some((setting) => setting !== undefined && setting !== null);

    return held || saysCertificate(connection);
}

/** What a format loses of a connection: where it ends up, what it holds, and the rows it keeps. */
export function connectionNoteOf(
    data: WorkspaceData,
    connection: Connection,
    unkept: UnkeptLevels,
): LevelNote {
    const queryOff = (connection.params ?? []).some(({ enabled }) => !enabled);
    const rows = { query: connection.params, headers: connection.headers, auth: connection.auth };
    const dialed = { connection, auth: connectionAuthOf(connection, data) };
    const losses = [
        ...connectionScriptsLossOf(connection.scripts, unkept),
        unkept.asServer?.connection,
        ...connectionLossesOf(dialed, unkept.connectionLost),
        ...(data.collections.length > 1 ? [unkept.connections] : []),
        ...(queryOff ? [unkept.connectionQueryOff] : []),
        ...(holdsSettings(connection) ? [unkept.connectionSettings] : []),
        ...detailLossesOf(rows, lostDetailsOf(unkept.request)),
    ].filter((loss) => loss !== undefined);

    return losses.length === 0 ? {} : { unkept: losses };
}
