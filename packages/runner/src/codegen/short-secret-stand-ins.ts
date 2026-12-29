import { createHmac, randomBytes } from 'node:crypto';

import { longestFirst, redactSpellings, tooShortToHide } from '@mandor/vars';

import type { SendGuard } from '../request/guarded-resolution.js';

/** Of this process alone: what stands for a value says nothing of it outside. */
const KEY = randomBytes(32);

/** Ports no service usually has: what stands for a number is one of them. */
const FIRST_PORT = 10_000;
const PORTS = 55_536;

/**
 * What stands for a secret while its code is written. One too short to be searched for in a text
 * cannot be hidden by looking for it, so another value is resolved in its place that can: letters
 * and digits alone, which no writer encodes, and for digits a number a port can be. The same value
 * always gets the same one, so nothing piles up with each use. Any other value stands as it is.
 */
export function standInOf(value: string): string {
    if (value === '' || !tooShortToHide(value)) {
        return value;
    }

    const digest = createHmac('sha256', KEY).update(value).digest();

    if (/^\d+$/u.test(value)) {
        return String(FIRST_PORT + (digest.readUInt32BE(0) % PORTS));
    }

    return `s${digest.toString('hex').slice(0, 23)}`;
}

/** What a secret is resolved as; `undefined` resolves it as one with no value. */
export type Stand = (value: string) => string | undefined;

/** Stands a value in for every short secret, and hides from a text the ones it stood in. */
export function hiddenStandIns(): { stand: Stand; hide: (text: string) => string } {
    const stood = new Set<string>();

    return {
        stand: (value) => {
            const standIn = standInOf(value);

            if (standIn !== value) {
                stood.add(standIn);
            }

            return standIn;
        },
        hide: (text) => redactSpellings(text, longestFirst([...stood])),
    };
}

/** Leaves every short secret without a value, so its `{{name}}` stays where it was. */
export function leftUnfilled(value: string): string | undefined {
    return standInOf(value) === value ? value : undefined;
}

function replaced(
    values: Readonly<Record<string, string>>,
    stand: Stand,
    secret: (name: string) => boolean,
): Record<string, string> {
    return Object.fromEntries(
        Object.entries(values).flatMap(([name, value]) => {
            const next = secret(name) ? stand(value) : value;

            return next === undefined ? [] : [[name, next]];
        }),
    );
}

/** The guard with every secret a resolution can reach, wherever it comes from, as `stand` says. */
export function standingIn(guard: SendGuard, stand: Stand): SendGuard {
    const { scope, script } = guard;
    const marked = new Set(scope.secretNames);
    const isMarked = (name: string): boolean => marked.has(name);
    const kept = (values: Record<string, string>) => replaced(values, stand, () => true);
    const handed =
        scope.handed === undefined ? {} : { handed: replaced(scope.handed, stand, isMarked) };

    return {
        ...guard,
        scope: {
            ...scope,
            secrets: kept(scope.secrets),
            globals: { values: scope.globals.values, secrets: kept(scope.globals.secrets) },
            ...handed,
        },
        script: replaced(script, stand, isMarked),
    };
}
