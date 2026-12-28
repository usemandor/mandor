import { entityNameSchema, newId, type Environment } from '@mandor/schema';
import { createPendingWrites, fireAndForget } from '@mandor/shell';

import { envStore } from '../env-store.js';
import { fileList } from './writable-variables.js';

type EnvironmentWrite = {
    workspaceId: string;
    environment: Environment;
    /** Told once the file holds all of it. */
    landed?: (() => void) | undefined;
};

const PENDING = createPendingWrites<string, EnvironmentWrite>((_key, write) => writeNow(write));

function keyOf(workspaceId: string, environmentId: string): string {
    return `${workspaceId}/${environmentId}`;
}

/**
 * Writes what the file can hold of an environment a moment after the last key, and keeps the
 * pending write alive even when its tab closes.
 */
export function scheduleEnvironmentWrite(
    workspaceId: string,
    environment: Environment,
    landed?: () => void,
): void {
    PENDING.schedule(keyOf(workspaceId, environment.id), { workspaceId, environment, landed });
}

/**
 * Sends every write of the workspace's environments still waiting for the typing to stop, now:
 * the files are about to be read again.
 */
export function flushPendingEnvironmentWrites(workspaceId: string): Promise<void> {
    return PENDING.flushWhere((key) => key.startsWith(`${workspaceId}/`));
}

/**
 * Makes an environment, on the list at once, and answers its id. One that disk refuses takes with
 * it what was to be written in it; a name typed meanwhile goes to the notice.
 */
export function addEnvironment(workspaceId: string, name: string): string {
    const id = newId();
    const key = keyOf(workspaceId, id);
    const typedSince = (): string | undefined => {
        const typed = PENDING.waiting(key)?.environment.name;

        return typed === name ? undefined : typed;
    };

    fireAndForget(
        envStore
            .getState()
            .create(workspaceId, name, id, typedSince)
            .then((made) => {
                if (made === null) {
                    PENDING.cancel(key);
                }
            }),
    );

    return id;
}

/**
 * Deletes an environment along with what was still to be written in it: a write that arrived once
 * the file is gone would only say the environment does not exist. A deletion that is refused puts
 * the write back.
 */
export async function removeEnvironment(
    workspaceId: string,
    environmentId: string,
): Promise<boolean> {
    const key = keyOf(workspaceId, environmentId);
    const held = PENDING.waiting(key);

    PENDING.cancel(key);

    const removed = await envStore.getState().remove(workspaceId, environmentId);

    // What was typed while the deletion was out is newer than what was held back.
    if (!removed && held !== undefined && PENDING.waiting(key) === undefined) {
        PENDING.schedule(key, held);
    }

    return removed;
}

async function writeNow({ workspaceId, environment, landed }: EnvironmentWrite): Promise<void> {
    const list = fileList(environment.variables);
    // Without a name the environment keeps the one it had, and its variables are still written.
    const named = entityNameSchema.safeParse(environment.name).success;
    const written = await envStore.getState().update(workspaceId, environment.id, {
        ...(named ? { name: environment.name } : {}),
        variables: list.variables,
    });

    if (!written) {
        return;
    }

    list.landed();

    if (named && list.whole) {
        landed?.();
    }
}
