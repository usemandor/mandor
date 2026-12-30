import type { Environment, Variable } from '@mandor/schema';

import { markedSecretValues } from '../secret/session-secrets.js';
import type { EnvironmentPlace, EnvironmentScope } from './environment-scope.js';
import type { NamingValues } from './named-destination.js';

/** What the call brought of its own, kept to say why a secret stayed. */
export function broughtBy(place: EnvironmentPlace): Pick<EnvironmentScope, 'asked' | 'urlByCall'> {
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
    place: EnvironmentPlace,
    secretNames: readonly string[],
    sources: NamingValues,
): Pick<EnvironmentScope, 'naming'> {
    const brought = markedSecretValues(secretNames, place.asked ?? {}).length > 0;

    if (!brought && place.urlByCall !== true) {
        return {};
    }

    return { naming: [...sources, place.handed ?? {}] };
}
