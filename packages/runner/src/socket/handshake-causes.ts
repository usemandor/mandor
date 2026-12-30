import { resolveText, sameDestination, type VariableScope } from '@mandor/vars';

import { variableScopeOf } from '../environment/environment-scope.js';
import {
    causesOf,
    namesWritten,
    offCause,
    reachedCause,
    type WithheldCause,
    type WithheldCauses,
} from '../request/withheld-causes.js';
import type { ConnectionGuard } from './before-connect.js';
import { writtenKeys, type ConnectionTemplate } from './connection-effects.js';

/**
 * Why a socket lives with its secrets off: a script moved where it goes, or shaped the handshake
 * of a Socket.IO that may ride polling, which follows a redirect with every header.
 */
export type SecretsOff = 'destination' | 'polling' | null;

/** What the header whose name resolves to `Host` says under a scope, when there is one. */
function hostLine(template: ConnectionTemplate, scope: VariableScope): string | undefined {
    const line = Object.entries(template.headers ?? {}).findLast(
        ([name]) => resolveText(name, scope).text.toLowerCase() === 'host',
    );

    return line === undefined ? undefined : resolveText(line[1], scope).text;
}

/** The `Host` line says something else under the second scope than under the first. */
export function hostLineMoved(
    template: ConnectionTemplate,
    base: VariableScope,
    scope: VariableScope,
): boolean {
    return hostLine(template, base) !== hostLine(template, scope);
}

/** A guarded handshake as it was judged. */
type Judged = {
    guard: ConnectionGuard;
    templates: Record<string, string>;
    composed: VariableScope;
    secretsOff: SecretsOff;
    /** The scripts or the values of the call took it elsewhere. */
    elsewhere: boolean;
};

/** Why a socket with its secrets off lives so: a polling Socket.IO, or where it goes. */
function offCauseOf({ guard, secretsOff, elsewhere }: Judged): WithheldCause | undefined {
    if (secretsOff !== 'destination') {
        return secretsOff ?? undefined;
    }

    const base = variableScopeOf(guard.scope);
    const asked = variableScopeOf(guard.scope, guard.scope.asked);
    const byAsked =
        !sameDestination(
            resolveText(guard.base.url, base).text,
            resolveText(guard.base.url, asked).text,
        ) || hostLineMoved(guard.applied.template, base, asked);

    return offCause({ elsewhere, byAsked });
}

/** Why each name of a guarded handshake stayed, and why the socket stays off. */
export type HandshakeCauses = {
    offCause?: WithheldCause | undefined;
    causeOf: (name: string) => WithheldCause;
};

export function handshakeCauses(judged: Judged): HandshakeCauses {
    const { guard, templates, composed } = judged;
    const off = offCauseOf(judged);

    if (off !== undefined) {
        return { offCause: off, causeOf: () => off };
    }

    const causeOf = reachedCause({
        scope: composed,
        asked: Object.keys(guard.scope.asked ?? {}),
        written: namesWritten(templates, writtenKeys(guard.applied), composed),
    });

    return { causeOf };
}

/** What an open tells of its names: why only where a script had a say and one stayed. */
export function withheldTold(
    names: string[],
    causes: HandshakeCauses | undefined,
): { withheld: string[]; offCause?: WithheldCause; withheldCauses?: WithheldCauses } {
    const off = causes?.offCause;

    return {
        withheld: names,
        ...(off === undefined ? {} : { offCause: off }),
        ...(causes === undefined || names.length === 0
            ? {}
            : { withheldCauses: causesOf(names, causes.causeOf) }),
    };
}
