import { namesDestination } from '../environment/named-destination.js';
import { variableScopeOf } from '../environment/environment-scope.js';
import type { WsOpenRequest } from '@mandor/ipc';
import {
    resolveTemplates,
    resolveText,
    scriptGuard,
    type ScriptGuardVerdict,
    type VariableScope,
} from '@mandor/vars';

import type { ConnectionGuard } from './before-connect.js';
import { wroteHandshake, writtenKeys } from './connection-effects.js';
import { handshakeCauses, type HandshakeCauses, hostLineMoved } from './handshake-causes.js';
import type { SecretsOff } from './resolve-ws-open.js';

/** What a handshake goes out with, and what stayed of it. */
export type Handshake = {
    values: Record<string, string>;
    composed: VariableScope;
    secretsOff: SecretsOff;
    withheld: string[];
    /** Why its names stayed; absent where no script has a say. */
    causes?: HandshakeCauses;
};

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
export function guardedHandshake(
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
        hostMoved: hostLineMoved(guard.applied.template, base, composed),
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

    return {
        values: sent.values,
        composed,
        secretsOff,
        withheld: sent.withheld ?? [],
        causes: handshakeCauses({
            guard,
            templates,
            composed,
            secretsOff,
            elsewhere: judged.destinationMoved,
        }),
    };
}
