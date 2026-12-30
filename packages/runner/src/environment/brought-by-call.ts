import type { Environment, Variable } from '@mandor/schema';

import { markedSecretValues } from '../secret/session-secrets.js';
import type { NamingValues } from './named-destination.js';

type Values = Readonly<Record<string, string>>;

/** What a place says a call brought, the part of it this file reads. */
type Brought = {
    handed?: Values | undefined;
    asked?: Values | undefined;
    urlByCall?: boolean | undefined;
};

/** What the call brought of its own, kept to say why a secret stayed. */
export function broughtBy(place: Brought): { asked?: Values; urlByCall?: boolean } {
    return {
        ...(place.asked === undefined ? {} : { asked: place.asked }),
        ...(place.urlByCall === undefined ? {} : { urlByCall: place.urlByCall }),
    };
}

/** The names the environment and the globals declare, switched on. */
export function declaredNamesOf(
    environment: Environment | null,
    globals: readonly Variable[],
): readonly string[] {
    return [...(environment?.variables ?? []), ...globals]
        .filter((variable) => variable.enabled)
        .map((variable) => variable.name);
}

/** What may name a host for a call that brought a secret or a url; nothing when it did not. */
export function namingOf(
    place: Brought,
    secretNames: readonly string[],
    sources: NamingValues,
): { naming?: NamingValues } {
    const brought = markedSecretValues(secretNames, place.asked ?? {}).length > 0;

    if (!brought && place.urlByCall !== true) {
        return {};
    }

    return { naming: [...sources, place.handed ?? {}] };
}
