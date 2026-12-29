import { childPath, componentName, responseFileName } from '@mandor/schema';
import { bridge, closeTabsOf, originName } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { freeModelName } from './free-model-name.js';
import { landingModel } from './model-landing.js';
import { responseNames } from './model-nodes.js';
import { modelTree } from './model-tree.js';
import { openResponse } from './open-response.js';
import { cancelResponseWrite } from './pending-response-write.js';
import { BLANK_ANSWER, tidyAnswer, type ResponseAnswer } from './response-answer.js';
import { responseResource } from './response-resource.js';

/** What a shared response is born with: nothing, or what another one already answers. */
type NewResponse = { folder?: string; answer?: ResponseAnswer };

/** A shared response on its way to disk: its row is in the tree already. */
export type FiledResponse = {
    name: string;
    path: string;
    resource: string;
    /** Whether disk took it. */
    made: Promise<boolean>;
};

/**
 * Puts a new shared response in the tree, under `base` numbered when another wears it, and sends
 * it to disk.
 */
export function fileResponse(
    workspaceId: string,
    base: string,
    { folder = '', answer = BLANK_ANSWER }: NewResponse = {},
): FiledResponse {
    const store = modelsStore.getState();
    const name = freeModelName(componentName(base, 'Response'), responseNames(store.nodes));
    const resource = responseResource(originName(), workspaceId, name);
    const path = childPath(folder, responseFileName(name));
    const node = { kind: 'response' as const, path, name, title: name, status: answer.status };

    store.setAnswer(resource, tidyAnswer(answer));

    const made = modelTree.write(workspaceId, [
        {
            change: { kind: 'add', parent: folder, node },
            write: () =>
                bridge.response.create({ workspaceId, name, folder, ...tidyAnswer(answer) }),
        },
    ]);

    landingModel(resource, made);

    return { name, path, resource, made };
}

/**
 * Makes a shared response and opens it, and leaves its row naming it. Row, tab and field are on
 * screen at once; the file follows.
 */
export async function createResponse(
    workspaceId: string,
    base: string,
    options: NewResponse = {},
): Promise<void> {
    const { made, name, path, resource } = fileResponse(workspaceId, base, options);

    openResponse(name, { workspaceId });
    modelTree.showLine(workspaceId, path);
    modelsStore.getState().nameJustMade(path);

    if (!(await made)) {
        // Disk refused it: the tab goes with the row, as if it had never been asked for.
        cancelResponseWrite(resource);
        modelsStore.getState().setRenaming(null);
        closeTabsOf(resource);
    }
}
