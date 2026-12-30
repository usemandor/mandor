import type { HttpSend, RequestLine } from '@mandor/schema';
import {
    answerSpellings,
    resolveTemplates,
    resolveText,
    scriptGuard,
    type VariableScope,
} from '@mandor/vars';

import { type EnvironmentScope, variableScopeOf } from '../environment/environment-scope.js';
import { namesDestination } from '../environment/named-destination.js';
import { markedSecretValues } from '../secret/session-secrets.js';
import { wroteAny, type AppliedEffects, type WrittenParts } from './apply-script-effects.js';
import { resolvedText } from './request-templates.js';
import { hostMoved, movedCause } from './destination-moves.js';
import {
    causesOf,
    namesWritten,
    reachedCause,
    type WithheldCause,
    type WithheldCauses,
} from './withheld-causes.js';

type ResolveTemplatesResult = ReturnType<typeof resolveTemplates>;

/** What a send that may have run scripts brings to its resolution. */
export type SendGuard = {
    /** The disk as the scripts saw it, read once for scripts, variables, headers and auth. */
    scope: EnvironmentScope;
    /** What scripts set in the place of the send: the level above every other. */
    script: Readonly<Record<string, string>>;
    /** The request as the window sent it, before any script. */
    base: HttpSend;
    applied: AppliedEffects;
};

/** What the rule of destination decided of one send. */
type GuardVerdict = {
    /** The destination moved: nothing secret goes out, the auth neither. */
    sendOff: boolean;
    influenced: boolean;
    destinationMoved: boolean;
    /** Secret names left as `{{name}}`. */
    withheld: string[];
};

/** What a hop to another origin must not take of a send a script shaped. */
type GuardedSecrets = {
    /** Resolved names of the header lines that carry a secret. */
    headers: string[];
    bodySecret: boolean;
    spellings: string[];
};

/** What the rule of destination decided of a send, and what of it a redirect must not carry. */
export type GuardedRequest = Pick<GuardVerdict, 'influenced' | 'destinationMoved' | 'withheld'> &
    GuardedSecrets & { withheldCauses: WithheldCauses };

export type GuardedTemplates = {
    resolved: ResolveTemplatesResult;
    verdict: GuardVerdict;
    secrets: GuardedSecrets;
    /** Why a name of this send stayed, its auth's included. */
    causeOf: (name: string) => WithheldCause;
};

type Field = WrittenParts['fields'] extends Set<infer F> ? F : never;

/** The template each written field resolves in; the method has none. */
const KEY_OF_FIELD: Record<Field, string | undefined> = {
    url: 'url',
    body: 'body',
    method: undefined,
};

const BODY_KEY = /^(?:body|field:|graphql:)/u;

/** A header line, by its name or its value: either may carry the secret. */
const HEADER_LINE = /^header:\d+:(?:key|value)$/u;

function lineKeys(prefix: string, lines: readonly RequestLine[], written: Set<RequestLine>) {
    return lines.flatMap((line, index) =>
        written.has(line)
            ? [`${prefix}:${String(index)}:key`, `${prefix}:${String(index)}:value`]
            : [],
    );
}

/**
 * The keys of `requestTemplates` a script wrote, on the lists that are sent: a line is found by
 * identity, so an inherited line in front of it or a delete before it moves nothing.
 */
function writtenKeys(applied: AppliedEffects, sent: readonly RequestLine[]): Set<string> {
    const { fields, lines } = applied.written;

    return new Set([
        ...[...fields].flatMap((field) => KEY_OF_FIELD[field] ?? []),
        ...lineKeys('header', sent, lines),
        ...lineKeys('query', applied.request.query, lines),
    ]);
}

/** The keys whose text, as it resolves, carries a secret. */
function secretKeys(
    templates: Record<string, string>,
    scope: VariableScope,
    off: (field: string) => boolean,
): string[] {
    return Object.entries(templates)
        .filter(([key, template]) => {
            const resolved = resolveText(template, scope, off(key) ? { secrets: 'off' } : {});

            return resolved.used.some((used) => used.secret);
        })
        .map(([key]) => key);
}

/** The resolved names of the header lines whose name or value carries a secret, once each. */
function headerNames(keys: readonly string[], resolved: ResolveTemplatesResult): string[] {
    const names = new Set(
        keys.filter((key) => HEADER_LINE.test(key)).map((key) => key.replace(/:value$/u, ':key')),
    );

    return Object.entries(resolved.values)
        .filter(([key]) => names.has(key))
        .map(([, name]) => name);
}

/** What a hop to another origin must not take, given the keys of the templates with a secret. */
function secretsOf(
    guard: SendGuard,
    resolved: ResolveTemplatesResult,
    keys: readonly string[],
): GuardedSecrets {
    const { secrets, globals, secretNames } = guard.scope;
    const kept = Object.values({ ...globals.secrets, ...secrets });

    return {
        headers: headerNames(keys, resolved),
        bodySecret: keys.some((key) => BODY_KEY.test(key)),
        // Every secret of the place, not only the ones the request named: a hop whose address
        // spells one of them is held either way.
        spellings: answerSpellings([
            ...kept,
            ...markedSecretValues(secretNames, guard.scope.handed ?? {}),
            ...markedSecretValues(secretNames, guard.script),
        ]),
    };
}

type Held = {
    guard: SendGuard;
    templates: Record<string, string>;
    sent: readonly RequestLine[];
    /** The keys a script wrote. */
    keys: ReadonlySet<string>;
    scope: VariableScope;
};

/** Why a name of this send stayed: where it goes, or else what a script or a value wrote. */
function causeOfSend(
    { guard, templates, sent, keys, scope }: Held,
    { sendOff, elsewhere }: { sendOff: boolean; elsewhere: boolean },
): (name: string) => WithheldCause {
    if (sendOff) {
        const cause = movedCause({ scope: guard.scope, url: guard.base.url, sent, elsewhere });

        return () => cause;
    }

    return reachedCause({
        scope,
        asked: Object.keys(guard.scope.asked ?? {}),
        written: namesWritten(templates, keys, scope),
    });
}

/**
 * The rule both scripts and person live by in a send. With no value of a script and nothing
 * written, the send resolves as it always did. Otherwise a field a script wrote resolves with
 * secrets off, and when the destination moved —the origin of the request as written is not the
 * one that goes out, or a script touched `Host`— the whole send does: a host a script chose
 * receives no secret.
 */
export function guardedResolution(
    guard: SendGuard,
    templates: Record<string, string>,
    sent: readonly RequestLine[],
): GuardedTemplates {
    const scope = variableScopeOf(guard.scope, guard.script);
    const written = wroteAny(guard.applied);
    const asWritten = !written && Object.keys(guard.script).length === 0;

    if (asWritten && guard.scope.naming === undefined) {
        const resolved = resolveTemplates(templates, scope);
        const verdict: GuardVerdict = {
            sendOff: false,
            influenced: false,
            destinationMoved: false,
            withheld: [],
        };

        return {
            resolved,
            verdict,
            secrets: { headers: [], bodySecret: false, spellings: [] },
            causeOf: reachedCause({ scope, asked: [] }),
        };
    }

    const base = variableScopeOf(guard.scope);
    const keys = writtenKeys(guard.applied, sent);
    const fieldsOff = (field: string): boolean => keys.has(field);
    const first = resolveTemplates(templates, scope, { secretsOff: fieldsOff });
    const final = resolvedText(first.values, 'url');
    const judged = scriptGuard({
        base: resolveText(guard.base.url, base).text,
        final,
        wroteHost: guard.applied.wroteHost,
        hostMoved: hostMoved(sent, base, scope),
        written,
        used: first.used,
    });
    const { influenced } = judged;
    const destinationMoved =
        judged.destinationMoved || !namesDestination(guard.scope, guard.base.url, final);
    const resolved = destinationMoved
        ? resolveTemplates(templates, scope, { secretsOff: () => true })
        : first;
    const verdict: GuardVerdict = {
        sendOff: destinationMoved,
        influenced,
        destinationMoved,
        withheld: resolved.withheld ?? [],
    };
    // A send whose destination moved resolved with secrets off: no secret is left to hold back.
    const carrying = influenced && !destinationMoved ? secretKeys(templates, scope, fieldsOff) : [];

    const causeOf = causeOfSend(
        { guard, templates, sent, keys, scope },
        { sendOff: destinationMoved, elsewhere: judged.destinationMoved },
    );

    return { resolved, verdict, secrets: secretsOf(guard, resolved, carrying), causeOf };
}

/**
 * The verdict a send carries to the wire; the lines of an auth that carries a secret count too,
 * and so do the names an auth left as written.
 */
export function guardedRequest(
    guarded: GuardedTemplates,
    authHeaders: readonly string[],
    authWithheld: readonly string[] = [],
): GuardedRequest {
    const { influenced, destinationMoved, withheld } = guarded.verdict;

    const names = [...new Set([...withheld, ...authWithheld])];

    return {
        influenced,
        destinationMoved,
        withheld: names,
        withheldCauses: causesOf(names, guarded.causeOf),
        ...guarded.secrets,
        headers: [...guarded.secrets.headers, ...authHeaders],
    };
}
