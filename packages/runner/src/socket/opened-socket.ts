import type { ConnectionScripts, ConnectionTransport } from '@mandor/schema';

import type { EnvironmentPlace } from '../environment/environment-scope.js';
import type { WithheldCause } from '../request/withheld-causes.js';
import type { SecretsOff } from './handshake-causes.js';

/** What one live socket opened with; the send path reads it back instead of guessing. */
export type OpenedSocket = {
    environmentId: string | null;
    transport: ConnectionTransport;
    workspaceId: string;
    /** The scripts as they were when it opened: an edit counts from the next connect. */
    scripts: ConnectionScripts | undefined;
    /** Set for the life of the socket: every frame of it resolves with secrets off. */
    secretsOff: SecretsOff;
    /** Why they are off, to say it of what each frame left written. */
    offCause?: WithheldCause | undefined;
    /** The repo it opened in: its scripts read and set the values of that place. */
    place: EnvironmentPlace;
};
