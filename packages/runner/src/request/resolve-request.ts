import { failure, success, type Result } from '@mandor/ipc';
import {
    effectiveRequestSettings,
    itemParentOf,
    type HttpSend,
    type RequestLine,
} from '@mandor/schema';
import {
    assertSafeAuthority,
    resolveTemplates,
    trimHeaderValue,
    type AuthParts,
    type AuthSigning,
    type VariableScope,
} from '@mandor/vars';

import { headersWithAuth } from './headers-with-auth.js';
import type { HttpSendRequest } from './http-send.js';
import {
    type EnvironmentPlace,
    type EnvironmentScope,
    environmentScope,
    variableScopeOf,
} from '../environment/environment-scope.js';
import type { NetworkFor } from '../network/network-for.js';
import type { OAuthAccess } from '../auth/oauth/token-for.js';
import { resolveAuth, type TokenSource } from '../auth/resolve-auth.js';
import { noEffects } from './apply-script-effects.js';
import {
    guardedRequest,
    guardedResolution,
    type GuardedRequest,
    type GuardedTemplates,
    type SendGuard,
} from './guarded-resolution.js';
import {
    requestTemplates,
    resolvedBody,
    resolvedPairs,
    resolvedQuery,
    resolvedText,
    type ResolvedBody,
} from './request-templates.js';
import { sentHeaders } from './request-photo.js';
import type { ResolvedRequest } from './resolved-request.js';
import { sentUrlOf } from './sent-url.js';
import { type Unfilled, unfilledNamesOf } from './unfilled-names.js';
import { wireSettingsOf, type WireSettings } from './wire-settings.js';

/** A request with nothing left to resolve but the files its body names, and how to send it. */
export type WireRequest = WireSettings & {
    method: string;
    url: string;
    headers: [string, string][];
    body: ResolvedBody;
    signing?: AuthSigning | undefined;
    guarded?: GuardedRequest | undefined;
};

type ResolveOptions = {
    /** Stops the wait for an OAuth2 token, which may be a person at a browser. */
    signal?: AbortSignal | undefined;
    /** `skip` leaves the auth out: a question about the url alone must not ask for a token. */
    auth?: 'apply' | 'skip';
    /** A send of the person: the scripts it ran and the values they set. Absent: no level `script`. */
    guard?: SendGuard | undefined;
    /** Told the names the request leaves written for want of a value, before anything refuses. */
    onUnfilled?: ((unfilled: Unfilled) => void) | undefined;
};

/** What a url with no scheme goes over, where the body says it is not http. */
const SCHEME_OF_BODY: Partial<Record<HttpSend['body']['type'], 'grpc'>> = { grpc: 'grpc' };

const NO_AUTH_PARTS: AuthParts = { headers: [], query: [], cookies: [], subprotocols: [] };

/** What `resolvedRequestOf` adds to the options of a send: whether a token is asked for, and how. */
export type ResolvedOptions = ResolveOptions & TokenSource;

type Resolution = {
    scope: EnvironmentScope;
    composed: VariableScope;
    /** The headers that leave, the inherited ones merged and the deleted ones out. */
    headers: RequestLine[];
    values: Record<string, string>;
    missing: ReturnType<typeof resolveTemplates>['missing'];
    guarded?: GuardedTemplates | undefined;
};

/**
 * Every template of the request resolved. The headers of the folders come from the chain the
 * scope already read: one version of disk for auth, variables and headers. Merged, they count as
 * written, so they win over the auth's and the body's own, and their `{{var}}` resolve with the
 * scope of the request.
 */
function resolutionOf(
    scope: EnvironmentScope,
    request: HttpSend,
    guard: SendGuard | undefined,
): Resolution {
    const composed = variableScopeOf(scope, guard?.script);

    assertSafeAuthority(request.url, composed);

    const headers = sentHeaders(scope.chain, guard?.applied ?? noEffects(request));
    const templates = requestTemplates({ ...request, headers });

    if (guard === undefined) {
        const { values, missing } = resolveTemplates(templates, composed);

        return { scope, composed, headers, values, missing };
    }

    const guarded = guardedResolution(guard, templates, headers);
    const { values, missing } = guarded.resolved;

    return { scope, composed, headers, values, missing, guarded };
}

type AuthOf = Pick<
    Awaited<ReturnType<typeof resolveAuth>>,
    'parts' | 'carriesSecret' | 'withheld' | 'missing'
>;

/**
 * The auth of the request. A send whose destination a script moved resolves it with secrets off
 * and asks no token; an OAuth2 level never sees what scripts set.
 */
async function authOf(
    place: EnvironmentPlace,
    input: Omit<HttpSendRequest, 'sendId'>,
    resolution: Resolution,
    options: ResolvedOptions,
): Promise<AuthOf> {
    const { auth, signal, ...fetching } = options;

    if (auth === 'skip') {
        return { parts: NO_AUTH_PARTS, carriesSecret: false };
    }

    const { scope, composed, guarded } = resolution;
    const sendOff = guarded?.verdict.sendOff === true;

    return resolveAuth({
        root: place.root,
        workspaceId: input.workspaceId,
        own: input.request.auth,
        chain: scope.chain,
        scope: composed,
        environmentId: input.environmentId,
        signal,
        ...(guarded === undefined
            ? {}
            : { oauthScope: variableScopeOf(scope), secretsOff: sendOff }),
        ...(sendOff ? { tokens: 'none' } : fetching),
    });
}

/**
 * Resolves the request as written on screen against the environment: every template is final
 * and the auth is applied, ready to become bytes or code. The variable in the authority of the
 * url is refused by throwing, as the sockets of Async do. A name nobody defined is not a refusal:
 * it stays in the text as it was written, and what the server makes of it is the person's to
 * read in the answer. Only a url that is not absolute, or a path parameter with no value, cannot
 * go out at all, and the refusal names what is wrong.
 */
export async function resolvedRequestOf(
    place: EnvironmentPlace,
    input: Omit<HttpSendRequest, 'sendId'>,
    options: ResolvedOptions,
): Promise<Result<ResolvedRequest>> {
    const { request } = input;
    const scope =
        options.guard?.scope ??
        (await environmentScope(
            place,
            input.workspaceId,
            input.environmentId,
            itemParentOf(input.itemPath),
        ));
    const resolution = resolutionOf(scope, request, options.guard);
    const { parts, carriesSecret, withheld, missing } = await authOf(
        place,
        input,
        resolution,
        options,
    );

    if (parts.subprotocols.length > 0) {
        return failure('bad-request', 'a subprotocol does not apply to an http request');
    }

    const { values, headers, guarded } = resolution;

    options.onUnfilled?.(
        unfilledNamesOf({
            request,
            values,
            missing: [...resolution.missing, ...(missing ?? [])],
            secretNames: scope.secretNames,
            declaredNames: scope.declaredNames,
        }),
    );

    const { encodeUrl } = effectiveRequestSettings(request.settings);
    const url = sentUrlOf({
        url: resolvedText(values, 'url'),
        path: resolvedPairs('path', request.pathParams, values),
        query: {
            written: resolvedQuery(request.query, values),
            literal: parts.query,
            encode: encodeUrl,
        },
        scheme: SCHEME_OF_BODY[request.body.type],
    });

    if (!url.ok) {
        return url;
    }

    const authHeaders = carriesSecret ? parts.headers.map(([name]) => name) : [];

    return success({
        method: request.method.toUpperCase(),
        url: url.value,
        headers: headersWithAuth(
            resolvedPairs('header', headers, values).map(([name, value]) => [
                name,
                trimHeaderValue(value),
            ]),
            parts,
        ),
        body: resolvedBody(request.body, values),
        settings: request.settings,
        signing: parts.signing,
        ...(guarded === undefined
            ? {}
            : { guarded: guardedRequest(guarded, authHeaders, withheld) }),
    });
}

/** The request of a send: resolved, with the token fetched and the settings as transport. */
export async function resolveRequest(
    place: EnvironmentPlace,
    input: Omit<HttpSendRequest, 'sendId'>,
    options: ResolveOptions & { networkFor: NetworkFor; oauth: OAuthAccess },
): Promise<Result<WireRequest>> {
    const resolved = await resolvedRequestOf(place, input, { ...options, tokens: 'fetch' });

    if (!resolved.ok) {
        return resolved;
    }

    const { settings, ...rest } = resolved.value;

    return success({ ...rest, ...wireSettingsOf(settings) });
}
