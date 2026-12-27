import type { OAuthAccess } from '../auth/oauth/token-for.js';
import { resolveAuth } from '../auth/resolve-auth.js';
import {
    type EnvironmentPlace,
    type EnvironmentScope,
    environmentScope,
    variableScopeOf,
} from '../environment/environment-scope.js';
import { namesDestination } from '../environment/named-destination.js';
import type { NetworkFor } from '../network/network-for.js';
import type { WsOpenRequest } from '@mandor/ipc';
import type { ConnectionTransport } from '@mandor/schema';
import {
    assertSafeAuthority,
    resolveTemplates,
    resolveText,
    scriptGuard,
    type ScriptGuardVerdict,
    type VariableScope,
    withDefaultScheme,
} from '@mandor/vars';

import { wroteHandshake, writtenKeys, type ConnectionTemplate } from './connection-effects.js';
import type { ConnectionGuard } from './before-connect.js';
import { graphqlFieldsOf } from './graphql-fields.js';
import type { SocketOpenRequest } from './socket-requests.js';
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

/**
 * Why a socket lives with its secrets off: a script moved where it goes, or shaped the handshake
 * of a Socket.IO that may ride polling, which follows a redirect with every header.
 */
export type SecretsOff = 'destination' | 'polling' | null;

export type ResolvedWsOpen = {
    environmentId: string | null;
    request: SocketOpenRequest;
    secretsOff: SecretsOff;
    /** The secrets the handshake left as their name, because a script had a hand in it. */
    withheld: string[];
};

/** The scheme a url typed without one is dialed with, by the transport that dials it. */
const DEFAULT_SCHEME: Record<ConnectionTransport, string> = {
    graphql: 'ws',
    websocket: 'ws',
    socketio: 'http',
};

/** The scheme gate of one transport: websocket and Socket.IO are asserted apart. */
export type AssertSocketUrl = (transport: ConnectionTransport, value: string) => URL;

/** What whoever dials answers of an open: the scheme of its url, its network and its tokens. */
export type OpenGate = { assertUrl: AssertSocketUrl; networkFor: NetworkFor; oauth: OAuthAccess };

type Handshake = {
    values: Record<string, string>;
    composed: VariableScope;
    secretsOff: SecretsOff;
    withheld: string[];
};

/** What the header whose name resolves to `Host` says under a scope, when there is one. */
function hostLine(template: ConnectionTemplate, scope: VariableScope): string | undefined {
    const line = Object.entries(template.headers ?? {}).findLast(
        ([name]) => resolveText(name, scope).text.toLowerCase() === 'host',
    );

    return line === undefined ? undefined : resolveText(line[1], scope).text;
}

/** The `Host` line says something else once the script level takes part. */
function hostMoved(template: ConnectionTemplate, base: VariableScope, scope: VariableScope) {
    return hostLine(template, base) !== hostLine(template, scope);
}

/** A Socket.IO dials by polling unless it was told websocket alone, the default of the client. */
function secretsOffOf(verdict: ScriptGuardVerdict, input: WsOpenRequest): SecretsOff {
    if (verdict.destinationMoved) {
        return 'destination';
    }

    const polls =
        input.transport === 'socketio' && input.socketio?.engineTransport !== 'websocket-only';

    return verdict.influenced && polls ? 'polling' : null;
}

/**
 * The rule of destination over a handshake. With no value of a script and nothing written, it
 * resolves as it always did. Otherwise a line a script wrote resolves with secrets off; and when
 * the destination moved, or a script shaped a Socket.IO that may poll, the whole socket does.
 */
function guardedHandshake(
    guard: ConnectionGuard,
    templates: Record<string, string>,
    input: WsOpenRequest,
): Handshake {
    const composed = variableScopeOf(guard.scope, guard.script);
    const written = wroteHandshake(guard.applied);

    if (!written && Object.keys(guard.script).length === 0) {
        const { values } = resolveTemplates(templates, composed);

        return { values, composed, secretsOff: null, withheld: [] };
    }

    const base = variableScopeOf(guard.scope);
    const keys = writtenKeys(guard.applied);
    const first = resolveTemplates(templates, composed, { secretsOff: (key) => keys.has(key) });
    // `templatesOf` always names the url.
    const final = String(first.values['url']);
    const judged = scriptGuard({
        base: resolveText(guard.base.url, base).text,
        final,
        wroteHost: guard.applied.wroteHost,
        hostMoved: hostMoved(guard.applied.template, base, composed),
        written,
        used: first.used,
    });
    const verdict = {
        ...judged,
        destinationMoved:
            judged.destinationMoved || !namesDestination(guard.scope, guard.base.url, final),
    };
    const secretsOff = secretsOffOf(verdict, input);
    const sent =
        secretsOff === null
            ? first
            : resolveTemplates(templates, composed, { secretsOff: () => true });

    return { values: sent.values, composed, secretsOff, withheld: sent.withheld ?? [] };
}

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

    return {
        environmentId,
        secretsOff: handshake.secretsOff,
        withheld: [...withheld],
        request: {
            connectionId: input.connectionId,
            transport: input.transport,
            url: urlWithAuthQuery(url, {
                written: handshakeParams(handshake.values, template),
                literal: parts.query,
                encode: input.encodeUrl,
            }),
            headers: headersWithAuth(handshakeHeaders(handshake.values), parts.headers),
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
