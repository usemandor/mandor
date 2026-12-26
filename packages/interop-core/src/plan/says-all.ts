import { connectionClaimFingerprint } from '../resource/connection-claim-fingerprint.js';
import { variablesIn } from '../resource/variables-in.js';
import { connectionReadBy } from './as-read-by.js';
import { fingerprintOf } from './fingerprint-of.js';

type Fields = Readonly<Record<string, unknown>>;

function isSame(left: unknown, right: unknown): boolean {
    return fingerprintOf({ value: left }) === fingerprintOf({ value: right });
}

/**
 * Whether an environment that stands already has every variable another one brings, as it brings
 * it. The value of a secret is never in the file, so nothing tells whether the one that comes is
 * the one kept: an environment that brings one is never taken for another.
 */
export function environmentSaysAll(standing: Fields, brought: Fields): boolean {
    const known = new Map(variablesIn(standing).map((variable) => [variable.name, variable]));

    return variablesIn(brought).every((variable) => {
        const hidden = variable.secret && variable.value !== '';

        return !hidden && isSame(known.get(variable.name), variable);
    });
}

/** Whether a connection that stands already says every part a document says of one, but its name. */
export function connectionSaysAll(standing: Fields, brought: Fields): boolean {
    const fields = { ...brought, name: '' };
    const read = connectionReadBy({ name: '', fields }, { ...standing, name: '' });

    return read === connectionClaimFingerprint('', fields);
}
