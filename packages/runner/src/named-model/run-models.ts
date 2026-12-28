import { requestResponses, type ResponseLevel, type SendableItem } from '@mandor/schema';
import type { NamedSchemas } from '@mandor/validate';

import { readModelSchemas } from '@mandor/store-fs';

import { callsAModel } from './called-models.js';

type Run = { place: { root: string }; workspaceId: string };

const READ = new WeakMap<object, Promise<NamedSchemas>>();

/**
 * Every model of a workspace, read once for whatever `owner` stands for, a run, a send or a
 * socket: all of it is judged by the same, however many checks ask.
 */
export function modelsReadOnce(
    owner: object,
    root: string,
    workspaceId: string,
): Promise<NamedSchemas> {
    const read = READ.get(owner) ?? readModelSchemas(root, workspaceId);

    READ.set(owner, read);

    return read;
}

/** The schemas an answer and the body that left are judged by. */
function schemasOf(item: SendableItem, chain: readonly ResponseLevel[]): (string | undefined)[] {
    const sent = 'bodySchema' in item ? item.bodySchema : undefined;
    const answers = requestResponses(chain, item).map(({ example }) => example.schema);

    return [sent, ...answers];
}

/**
 * The models a request of a run is judged by, when it calls one. They are read once for the whole
 * run: every request of it is judged by the same.
 */
export async function modelsOfRun(
    run: Run,
    item: SendableItem,
    chain: readonly ResponseLevel[] = [],
): Promise<NamedSchemas | undefined> {
    return callsAModel(schemasOf(item, chain))
        ? modelsReadOnce(run, run.place.root, run.workspaceId)
        : undefined;
}
