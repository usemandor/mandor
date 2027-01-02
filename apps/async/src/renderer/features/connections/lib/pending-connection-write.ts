import type { ConnectionChanges } from '@mandor/ipc';
import type { Connection } from '@mandor/schema';
import { createPendingWrites, fireAndForget } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import { connectionsStore } from '../connections-store.js';

import { addressToKeep } from './address-to-keep.js';
import { reportFailure, type Refusal } from './report-failure.js';
import type { WorkspaceScope } from './workspace-scope.js';

/** What an edit of the connection may touch. The id is the file name: never an edit. */
export type ConnectionWrite = Partial<Omit<Connection, 'id'>>;

/** `refused` marks what main already turned down once, and now waits for the next chance. */
type Waiting = {
    scope: WorkspaceScope;
    connectionId: string;
    changes: ConnectionWrite;
    refused?: true;
};

/** A write main turned down, and why. */
type Refused = { changes: ConnectionWrite; refusal: Refusal };

const PENDING = createPendingWrites<string, Waiting>((_key, waiting) => writeNow(waiting));

/** Two workspaces can list the same id: what one owes is never written to the other. */
function keyOf({ workspaceId }: WorkspaceScope, connectionId: string): string {
    return `${workspaceId}/${connectionId}`;
}

/** The connections main is still making: nothing is written over one before its file is there. */
const MAKING = new Map<string, Promise<boolean>>();

export function writeAfterMaking(
    scope: WorkspaceScope,
    connectionId: string,
    made: Promise<boolean>,
): void {
    const key = keyOf(scope, connectionId);

    MAKING.set(key, made);
    fireAndForget(made.finally(() => MAKING.delete(key)));
}

/** Whether main made it, once it says; nothing for one that is already on disk. */
export function connectionBeingMade(
    scope: WorkspaceScope,
    connectionId: string,
): Promise<boolean> | undefined {
    return MAKING.get(keyOf(scope, connectionId));
}

/**
 * Saves a connection on its own: the edit lands in the record at once and travels to disk the
 * moment the typing stops, so the user never has to think about saving. Edits that arrive
 * within the same pause travel together in one write.
 *
 * A refusal leaves the edit in the window and tells its code on the timeline; the interface
 * translates the code, never the raw message. What was refused goes out again with the next edit
 * of the connection, or when the queue is flushed, and says nothing more while nothing changed.
 */
export function scheduleConnectionWrite(
    scope: WorkspaceScope,
    connection: Connection,
    change: ConnectionWrite,
): void {
    const changes = {
        ...owedConnectionChanges(scope, connection.id),
        ...asKept(connection, change),
    };

    connectionsStore.getState().upsertConnection({ ...connection, ...change });
    PENDING.schedule(keyOf(scope, connection.id), { scope, connectionId: connection.id, changes });
}

/** The edit as the file takes it, while the window still shows the address as it is being typed. */
function asKept({ transport }: Connection, change: ConnectionWrite): ConnectionWrite {
    return change.url === undefined
        ? change
        : { ...change, url: addressToKeep(change.url, change.transport ?? transport) };
}

/** What was typed in a connection that its file does not have yet. */
export function owedConnectionChanges(
    scope: WorkspaceScope,
    connectionId: string,
): ConnectionWrite {
    return PENDING.waiting(keyOf(scope, connectionId))?.changes ?? {};
}

/** Lets go of what waits of a connection that is no longer there to be written. */
export function forgetConnectionWrites(scope: WorkspaceScope, connectionId: string): void {
    PENDING.cancel(keyOf(scope, connectionId));
}

/**
 * Drops what is still to be written of a connection about to be deleted, and answers how to take
 * it back. What was typed since goes over what was held.
 */
export function holdConnectionWrites(scope: WorkspaceScope, connectionId: string): () => void {
    const held = owedConnectionChanges(scope, connectionId);

    forgetConnectionWrites(scope, connectionId);

    return () => {
        const changes = { ...held, ...owedConnectionChanges(scope, connectionId) };

        if (Object.keys(changes).length > 0) {
            PENDING.schedule(keyOf(scope, connectionId), { scope, connectionId, changes });
        }
    };
}

/**
 * Sends every connection write still waiting for the typing to stop now, and answers once main
 * has them: the files changed under the window and are about to be read again.
 */
export function settlePendingConnectionWrites(): Promise<void> {
    return PENDING.flushWhere(() => true);
}

/**
 * Sends what waits of one connection now and answers once its file has it, or false when the
 * write was turned down: whatever is written over the connection next cannot land before it.
 * What had already been turned down before is tried once more and holds nothing back: a field
 * main will never take must not leave the connection refusing everything else.
 */
export async function settlePendingConnectionWrite(
    scope: WorkspaceScope,
    connectionId: string,
): Promise<boolean> {
    const key = keyOf(scope, connectionId);
    const retried = PENDING.waiting(key)?.refused === true;

    await PENDING.flush(key);

    return retried || PENDING.waiting(key)?.refused !== true;
}

async function writeNow({ scope, connectionId, changes, refused }: Waiting): Promise<void> {
    const made = connectionBeingMade(scope, connectionId);

    if (made !== undefined && !(await made)) {
        return;
    }

    const refusal = await send(scope, connectionId, changes);

    if (refusal === undefined) {
        return;
    }

    const left = await refusedOf(scope, connectionId, { changes, refusal });

    if (refused !== true) {
        tell(connectionId, left);
    }

    const kept = left.reduce<ConnectionWrite>((all, each) => ({ ...all, ...each.changes }), {});

    keep(scope, connectionId, kept);
}

/** What main said of a write it turned down; nothing when the file took it. */
async function send(
    scope: WorkspaceScope,
    connectionId: string,
    changes: ConnectionWrite,
): Promise<Refusal | undefined> {
    const result = await asyncBridge.connection.update({
        ...scope,
        changes: onTheWire(changes),
        connectionId,
    });

    return result.ok ? undefined : result.error;
}

/** A write that was turned down is one failure to the person: each cause is told once. */
function tell(connectionId: string, left: readonly Refused[]): void {
    const causes = new Map(left.map(({ refusal }) => [refusal.code, refusal]));

    for (const refusal of causes.values()) {
        reportFailure(connectionId, refusal);
    }
}

/**
 * The write is one for the whole pause, so one field main turns down takes the others with it:
 * each goes on its own, and what is returned is what the file still does not take, and why.
 */
async function refusedOf(
    scope: WorkspaceScope,
    connectionId: string,
    whole: Refused,
): Promise<readonly Refused[]> {
    const parts = partsOf(whole.changes);

    if (parts.length < 2) {
        return [whole];
    }

    const answers = await Promise.all(
        parts.map(async (changes) => {
            const refusal = await send(scope, connectionId, changes);

            return refusal === undefined ? [] : [{ changes, refusal }];
        }),
    );

    return answers.flat();
}

/** The transport and the address are judged together: one decides what the other may be. */
function partsOf({ transport, url, ...others }: ConnectionWrite): ConnectionWrite[] {
    const address = {
        ...(transport === undefined ? {} : { transport }),
        ...(url === undefined ? {} : { url }),
    };
    const rest = Object.entries(others).map(([field, value]): ConnectionWrite => ({
        [field]: value,
    }));

    return Object.keys(address).length === 0 ? rest : [address, ...rest];
}

/**
 * Leaves what was refused waiting. Typing that arrived meanwhile wins over it, and takes it along
 * when its own pause ends. A field that the window no longer shows as refused is left behind: what
 * replaced it on screen is what counts.
 */
function keep(scope: WorkspaceScope, connectionId: string, refused: ConnectionWrite): void {
    const key = keyOf(scope, connectionId);
    const newer = PENDING.waiting(key);
    const kept = stillShown(scope, connectionId, refused);

    if (Object.keys(kept).length === 0) {
        return;
    }

    const waiting = { scope, connectionId, changes: { ...kept, ...newer?.changes } };

    if (newer !== undefined && newer.refused !== true) {
        PENDING.schedule(key, waiting);

        return;
    }

    PENDING.hold(key, { ...waiting, refused: true });
}

function stillShown(
    { workspaceId }: WorkspaceScope,
    connectionId: string,
    changes: ConnectionWrite,
): ConnectionWrite {
    const { connections, homes } = connectionsStore.getState();
    const shown = connections.find(({ id }) => id === connectionId);

    if (shown === undefined || (homes[connectionId] ?? workspaceId) !== workspaceId) {
        return changes;
    }

    const now: ConnectionWrite = asKept(shown, shown);

    return Object.fromEntries(
        Object.entries(changes).filter(
            ([field, value]) => now[field as keyof ConnectionWrite] === value,
        ),
    );
}

/**
 * An edit that leaves the connection with no script says so with a field set to nothing, and
 * nothing is not something the channel can tell from a field it never got: it travels as `null`.
 */
function onTheWire(changes: ConnectionWrite): ConnectionChanges {
    if ('scripts' in changes && changes.scripts === undefined) {
        return { ...changes, scripts: null };
    }

    return changes;
}
