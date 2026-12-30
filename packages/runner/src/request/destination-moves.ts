import type { RequestLine } from '@mandor/schema';
import { resolveText, sameDestination, type VariableScope } from '@mandor/vars';

import { type EnvironmentScope, variableScopeOf } from '../environment/environment-scope.js';
import { offCause, type WithheldCause } from './withheld-causes.js';

/** The `Host` line resolves to another value under the second scope than under the first. */
export function hostMoved(
    sent: readonly RequestLine[],
    base: VariableScope,
    scope: VariableScope,
): boolean {
    const host = sent.find((line) => line.enabled && line.key.toLowerCase() === 'host');

    return (
        host !== undefined &&
        resolveText(host.value, base).text !== resolveText(host.value, scope).text
    );
}

type Moved = {
    scope: EnvironmentScope;
    /** The url of the request as the window or the call sent it, before any script. */
    url: string;
    sent: readonly RequestLine[];
    /** The scripts or the values of the call took it elsewhere. */
    elsewhere: boolean;
};

/** Why a send whose destination moved keeps every secret: told apart without any script. */
export function movedCause({ scope, url, sent, elsewhere }: Moved): WithheldCause {
    const base = variableScopeOf(scope);
    const asked = variableScopeOf(scope, scope.asked);
    const byAsked =
        !sameDestination(resolveText(url, base).text, resolveText(url, asked).text) ||
        hostMoved(sent, base, asked);

    return offCause({ elsewhere, byAsked, urlByCall: scope.urlByCall });
}
