import { collectionStore, itemResource, loadCollection } from '@mandor/collections';
import type { Empty, ResponseAddAnswer, Result } from '@mandor/ipc';
import { bridge, originName } from '@mandor/shell';

import { drawExamples } from './draw-examples.js';
import {
    callsResponse,
    requestsAt,
    withCall,
    withoutCall,
    type CalledResponse,
} from './shared-calls.js';
import { inExampleTurn } from './write-example-parts.js';

/** A write of many requests waits for the examples of each, and they wait for it. */
function inTurnOf<T>(
    workspaceId: string,
    paths: readonly string[],
    work: () => Promise<T>,
): Promise<T> {
    const resources = paths.map((path) => itemResource(originName(), workspaceId, path));

    return inExampleTurn(resources, work);
}

/** Reads back what disk holds: what was drawn when it refused is undrawn with that. */
async function settled<T>(
    workspaceId: string,
    paths: readonly string[],
    result: Result<T>,
): Promise<Result<T>> {
    await loadCollection(workspaceId, result.ok ? paths : undefined);

    return result;
}

/** Has every request at or under `under` call the shared response, and shows it at once. */
export function addShared(
    workspaceId: string,
    response: CalledResponse,
    under: string,
): Promise<Result<ResponseAddAnswer>> {
    const { read } = collectionStore.getState();
    const paths = requestsAt(read, under)
        .filter((node) => !callsResponse(node, response.name))
        .map((node) => node.path);

    drawExamples(paths, (node) => withCall(node, response));

    return inTurnOf(workspaceId, paths, async () => {
        const input = { workspaceId, name: response.name, under };

        return settled(workspaceId, paths, await bridge.response.add(input));
    });
}

/** Takes the call back off those requests: how an addition is undone. */
export function takeSharedOff(
    workspaceId: string,
    name: string,
    paths: string[],
): Promise<Result<Empty>> {
    drawExamples(paths, (node) => withoutCall(node, name));

    return inTurnOf(workspaceId, paths, async () => {
        const input = { workspaceId, name, paths };

        return settled(workspaceId, paths, await bridge.response.remove(input));
    });
}
