import type { ErrorCode, RecordStatus, WsState } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';

import type { ConnectionFault } from '../../activity/activity-entry.js';

import type { AskedSettings } from './lib/asked-settings.js';
import type { DialedTarget } from './lib/dialed-target.js';

/** One making or deletion of a connection on its way to disk. */
export type ConnectionChange = {
    workspaceId: string;
    id: string;
    kind: 'born' | 'gone';
    apply: () => void;
    /** Takes it back off the screen once main refused it. */
    undo: (code: ErrorCode) => void;
};

/** The resting answer for every connection the recorder does not write. */
export const RESTING_RECORDING: RecordStatus = Object.freeze({ active: false, entries: 0 });

/** One thing asked of a connection that did not go through, and which connection it was. */
type ConnectionFailure = { connectionId: string; fault: ConnectionFault };

export type ConnectionsSlice = {
    activeConnectionId: string | null;
    /** The settings asked for from outside the list, shown until closed; never saved. */
    askedSettings: AskedSettings | undefined;
    attempts: Record<string, number>;
    connections: Connection[];
    /** What each live connection was dialed with, to tell when the address was edited after. */
    dialed: Record<string, DialedTarget>;
    /** Why a socket could not open or fell: a state of the connection, cleared by the next dial. */
    faults: Record<string, ConnectionFault>;
    /**
     * The last send or request that failed, for the console to write as it happens. It is no
     * state of the connection: its line on the timeline is an entry like any other.
     */
    failure: ConnectionFailure | undefined;
    /** The names of the connections somebody else deleted, for the tabs still open on them. */
    goneNames: Record<string, string>;
    /** The workspace each id was last listed in: what the window holds under it is of that one. */
    homes: Record<string, string>;
    /** When each open socket opened, for the time it has been connected. */
    openedAt: Record<string, number>;
    /** What is already on screen and main has not answered yet. */
    pending: ConnectionChange[];
    recordings: Record<string, RecordStatus>;
    /**
     * Ids whose socket was let go for a namesake of another workspace: what main still says of
     * them is of that socket, until the next one dials.
     */
    released: Record<string, true>;
    /** Whether the list on screen was read: until then, an id it lacks says nothing. */
    read: boolean;
    /** The connection whose row is being renamed in place, if any. */
    renaming: string | null;
    /**
     * The connections that ran out of tries and open again when the network returns. Any move
     * of the person on one — connect, edit, delete — takes its mark, and so does any push after.
     */
    revivable: Record<string, true>;
    states: Record<string, WsState>;
    /** How long the attempt under way waits before it dials, when main said it. */
    waits: Record<string, number>;
};

export function initialConnectionsSlice(): ConnectionsSlice {
    return {
        activeConnectionId: null,
        askedSettings: undefined,
        attempts: {},
        connections: [],
        dialed: {},
        faults: {},
        failure: undefined,
        goneNames: {},
        homes: {},
        openedAt: {},
        pending: [],
        read: false,
        recordings: {},
        released: {},
        renaming: null,
        revivable: {},
        states: {},
        waits: {},
    };
}
