import type { ScriptRunInput } from '@mandor/script';

import { variableScopeOf, type EnvironmentScope } from '../environment/environment-scope.js';

// Any mention of `crypto`: `mandor` goes by other names (`const m = mandor`, a parameter), and
// the worker loads `mandor.crypto` for the same word.
const NAMES_SIGNING = /\bcrypto\b/u;

export function namesSigning(source: string): boolean {
    return NAMES_SIGNING.test(source);
}

/** What the worker fills a signature with: the levels of the send. */
export type SigningLevels = NonNullable<ScriptRunInput['signing']>;

/** A level as the worker takes it. A secret with no text is no value to sign with. */
function levelOf({ name, values, secret = [] }: ReturnType<typeof variableScopeOf>[number]) {
    const held = Object.entries(values).filter(
        ([key, value]) => value !== '' || !secret.includes(key),
    );

    return { name, values: Object.fromEntries(held), secret: [...secret] };
}

/**
 * The levels `mandor.crypto` resolves against: those of the send, with what scripts set on top.
 * The built-in ones stay out: the worker makes its own, since each send makes them anew.
 */
export function signingScopeOf(
    scope: EnvironmentScope,
    set: Readonly<Record<string, string>>,
): SigningLevels {
    return variableScopeOf(scope, set)
        .filter((level) => level.name !== 'dynamic')
        .map(levelOf);
}
