import type * as Optional from './optional-guest.js';

/** Every name only the optional guest gives: a script that writes none of them never loads it. */
const NAMED =
    /\b(?:crypto|TextEncoder|TextDecoder|URL|(?:set|clear)(?:Timeout|Interval)|queueMicrotask|structuredClone)\b/u;

const NONE: Optional.OptionalGuest = { guests: [], names: {}, signs: false };

let loaded: typeof Optional | undefined;

/** The optional guest and what hosts it, loaded at the first script that names a piece of it. */
export async function loadOptionalGuest(source: string): Promise<typeof Optional | undefined> {
    if (!NAMED.test(source)) {
        return undefined;
    }

    loaded ??= await import('./optional-guest.js');

    return loaded;
}

/** The pieces of the guest a source asks for, once `loadOptionalGuest` took that source. */
export function loadedGuestOf(source: string): Optional.OptionalGuest {
    return (NAMED.test(source) ? loaded?.optionalGuestOf(source) : undefined) ?? NONE;
}
