import type { OAuthAccess } from '../auth/oauth/token-for.js';
import { resolveAuth } from '../auth/resolve-auth.js';
import {
    type EnvironmentPlace,
    type EnvironmentScope,
    environmentScope,
    variableScopeOf,
} from '../environment/environment-scope.js';
import type { WithheldCause, WithheldCauses } from '../request/withheld-causes.js';
import type { NetworkFor } from '../network/network-for.js';
import type { WsOpenRequest } from '@mandor/ipc';
import type { ConnectionTransport } from '@mandor/schema';
import {
    assertSafeAuthority,
    resolveTemplates,
    resolveText,
    withDefaultScheme,
} from '@mandor/vars';

import { guardedHandshake, type Handshake } from './guarded-handshake.js';
import { type SecretsOff, withheldTold } from './handshake-causes.js';
import type { ConnectionGuard } from './before-connect.js';
import { graphqlFieldsOf } from './graphql-fields.js';
import { grpcOpenFields } from './grpc-fields.js';
import { handshakeHeaderLinesOf } from './handshake-header-lines.js';
import { mqttFieldsOf } from './mqtt-fields.js';
import { resolverOf } from './resolve-ws-send.js';
import { stompFieldsOf } from './stomp-fields.js';
import type { SocketOpenRequest } from './socket-requests.js';
import { subscriptionsFieldOf } from './socket-subscription.js';
import {
    definedOf,
    handshakeHeaders,
    headersWithAuth,
    handshakeParams,
    socketioFieldsOf,
    subprotocolsField,
    templatesOf,
    urlWithAuthQuery,
} from './ws-open-parts.js';

export type ResolvedWsOpen = {
    environmentId: string | null;
    request: SocketOpenRequest;
    secretsOff: SecretsOff;
    /** The secrets the handshake left as their name, because a script had a hand in it. */
    withheld: string[];
    /** Why each of them stayed; absent when none did. */
    withheldCauses?: WithheldCauses;
    /** Why the socket lives with its secrets off, when it does. */
    offCause?: WithheldCause | undefined;
};

/** The scheme a url typed without one is dialed with, by the transport that dials it. */
const DEFAULT_SCHEME: Record<ConnectionTransport, string> = {
    graphql: 'ws',
    grpc: 'grpc',
    mqtt: 'mqtt',
    websocket: 'ws',
    socketio: 'http',
    sse: 'http',
    stomp: 'stomp',
};

/** The scheme gate of one transport: websocket and Socket.IO are asserted apart. */
export type AssertSocketUrl = (transport: ConnectionTransport, value: string) => URL;

/** What whoever dials answers of an open: the scheme of its url, its network and its tokens. */
export type OpenGate = { assertUrl: AssertSocketUrl; networkFor: NetworkFor; oauth: OAuthAccess };

/** The names the greeting of a GraphQL socket with its secrets off leaves as written. */
function greetingWithheld(input: WsOpenRequest, { secretsOff, composed }: Handshake): string[] {
    if (secretsOff === null) {
        return [];
    }

    const text = input.graphql?.connectionParams ?? '';

    return resolveText(text, composed, { secrets: 'off' }).withheld ?? [];
}

type AuthOf = {
    place: EnvironmentPlace;
    input: WsOpenRequest;
    scope: EnvironmentScope;
    handshake: Handshake;
    gate: OpenGate;
};

/**
 * The auth of the handshake. A connection is not in the collection: its chain has no folders, so
 * it is the workspace or the auth the connection carries itself. A socket that lives with its
 * secrets off resolves it off and asks no token; an OAuth2 level never sees what scripts set.
 */
function authOf(run: AuthOf, guarded: boolean) {
    const { place, input, scope, handshake, gate } = run;
    const { networkFor, oauth } = gate;
    const off = handshake.secretsOff !== null;

    return resolveAuth({
        root: place.root,
        workspaceId: input.workspaceId,
        own: input.template.auth,
        chain: scope.chain,
        scope: handshake.composed,
        environmentId: input.environmentId,
        ...(guarded ? { oauthScope: variableScopeOf(scope), secretsOff: off } : {}),
        ...(off ? { tokens: 'none' } : { networkFor, oauth }),
    });
}

export async function resolveWsOpen(
    place: EnvironmentPlace,
    input: WsOpenRequest,
    gate: OpenGate,
    guard?: ConnectionGuard,
): Promise<ResolvedWsOpen> {
    // The one the window says rules the connection: its own or, with none, the window's choice.
    // With neither, the default of the workspace stands in here.
    const environmentId = input.environmentId;
    // A connection is not in the collection: no folder of the tree resolves its url or headers.
    const scope =
        guard?.scope ?? (await environmentScope(place, input.workspaceId, environmentId, null));
    const template = guard?.applied.template ?? input.template;

    const composed = variableScopeOf(scope, guard?.script);

    assertSafeAuthority(template.url, composed);

    const templates = templatesOf(template, input.socketio?.auth);
    const handshake =
        guard === undefined
            ? {
                  values: resolveTemplates(templates, composed).values,
                  composed,
                  secretsOff: null,
                  withheld: [],
              }
            : guardedHandshake(guard, templates, input);
    const url = withDefaultScheme(String(handshake.values['url']), DEFAULT_SCHEME[input.transport]);

    gate.assertUrl(input.transport, url);

    const auth = await authOf({ place, input, scope, handshake, gate }, guard !== undefined);
    const { parts } = auth;
    const withheld = new Set([
        ...handshake.withheld,
        ...(auth.withheld ?? []),
        ...greetingWithheld(input, handshake),
    ]);
    const resolve = resolverOf(handshake.composed, handshake.secretsOff, withheld);
    const ofTransport = {
        ...grpcOpenFields(input, parts.signing, resolve),
        ...mqttFieldsOf(input, parts.pair, resolve),
        ...stompFieldsOf(input, parts.pair, resolve),
    };

    return {
        environmentId,
        secretsOff: handshake.secretsOff,
        ...withheldTold([...withheld], handshake.causes),
        request: {
            connectionId: input.connectionId,
            transport: input.transport,
            url: urlWithAuthQuery(url, {
                written: handshakeParams(handshake.values, template),
                literal: parts.query,
                encode: input.encodeUrl,
            }),
            headers: headersWithAuth(
                handshakeHeaders(handshake.values),
                handshakeHeaderLinesOf(input.transport, parts),
            ),
            ...ofTransport,
            ...subscriptionsFieldOf(input.subscriptions, resolve),
            ...socketioFieldsOf(input.socketio, handshake.values),
            ...graphqlFieldsOf(input, handshake.composed, handshake.secretsOff !== null),
            ...subprotocolsField(input, parts),
            ...definedOf(input, [
                'maximumMessageSizeBytes',
                'verifyCertificate',
                'handshakeTimeoutMs',
                'reconnect',
                'keepalive',
            ]),
        },
    };
}
