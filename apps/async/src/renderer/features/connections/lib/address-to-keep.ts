import {
    connectionUrlSchema,
    type ConnectionTransport,
    DEFAULT_SCHEME,
    urlMatchesTransport,
} from '@mandor/schema';
import { withDefaultScheme } from '@mandor/vars';

/**
 * The address a connection keeps of what was typed: one with no scheme takes the one it would be
 * dialed with, so `localhost:1883` is as good as `mqtt://localhost:1883`. One that is not an
 * address even so, or that takes its scheme from a variable, stays as it was typed.
 */
export function addressToKeep(typed: string, transport: ConnectionTransport): string {
    if (keeps(typed, transport)) {
        return typed;
    }

    const completed = withDefaultScheme(typed, DEFAULT_SCHEME[transport]);

    return keeps(completed, transport) ? completed : typed;
}

function keeps(url: string, transport: ConnectionTransport): boolean {
    return (
        url === '' ||
        (connectionUrlSchema.safeParse(url).success && urlMatchesTransport(transport, url))
    );
}
