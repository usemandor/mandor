import { childPath, modelFileName } from '@mandor/schema';
import { bridge, closeTabsOf, originName } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import type { ModelText } from '../models.slice.js';
import { freeModelName } from './free-model-name.js';
import { landingModel } from './model-landing.js';
import { modelNames } from './model-nodes.js';
import { modelResource } from './model-resource.js';
import { modelTree } from './model-tree.js';
import { openModel } from './open-model.js';
import { cancelModelWrite } from './pending-model-write.js';

/** What a model is born with: nothing, or what another one already says. */
type NewModel = { folder?: string; text?: ModelText };

const BLANK: ModelText = { description: '', schema: '' };

/** Adds the model of a name to the tree: its row and its schema are at once, the file follows. */
function writeModel(
    workspaceId: string,
    name: string,
    folder: string,
    text: ModelText,
): Promise<boolean> {
    const path = childPath(folder, modelFileName(name));
    const node = { kind: 'model' as const, path, name, title: name };

    // Its schema is known before the file is there: nothing is read for it.
    modelsStore.getState().setSchema(workspaceId, name, text.schema);

    return modelTree.write(workspaceId, [
        {
            change: { kind: 'add', parent: folder, node },
            write: () => bridge.model.create({ workspaceId, name, folder, ...text }),
        },
    ]);
}

/** Makes a model of a schema written elsewhere, and stays where the person is. */
export function saveAsModel(workspaceId: string, name: string, schema: string): Promise<boolean> {
    return writeModel(workspaceId, name, '', { description: '', schema });
}

/**
 * Makes a model and opens it, under `base` numbered when another wears it, and leaves its row
 * naming it. Row, tab and field are on screen at once; the file follows.
 */
export async function createModel(
    workspaceId: string,
    base: string,
    { folder = '', text = BLANK }: NewModel = {},
): Promise<void> {
    const store = modelsStore.getState();
    const name = freeModelName(base, modelNames(store.nodes));
    const resource = modelResource(originName(), workspaceId, name);
    const path = childPath(folder, modelFileName(name));

    store.setText(resource, text);

    const made = writeModel(workspaceId, name, folder, text);

    landingModel(resource, made);
    openModel(name, { workspaceId });
    modelTree.showLine(workspaceId, path);
    modelsStore.getState().nameJustMade(path);

    if (!(await made)) {
        // Disk refused it: the tab goes with the row, as if it had never been asked for.
        cancelModelWrite(resource);
        modelsStore.getState().setRenaming(null);
        closeTabsOf(resource);
    }
}
