import { assertModelName, type ItemOrigin } from '@mandor/schema';

import { documentOf } from '../disk/document-of.js';
import { documentTextWith } from '../disk/document-text.js';
import {
    addComponentFile,
    createComponent,
    createComponents,
    type NewComponent,
} from './create-component.js';

type NewModel = {
    name: string;
    folder?: string | undefined;
    description?: string | undefined;
    schema?: string | undefined;
    /** Only an import says it. */
    origin?: ItemOrigin | undefined;
};

/** The file of a brand new model: no key for what was not said. */
function newModelFile(model: NewModel): NewComponent {
    const { name, folder, description = '', schema = '', origin } = model;
    const content = {
        ...(description !== '' && { description }),
        schema,
        ...(origin !== undefined && { origin }),
    };

    assertModelName(name);

    return { kind: 'model', name, folder, text: documentTextWith(documentOf(content), {}) };
}

/** Writes one model and leaves the order of its folder as it is, as an import does. */
export async function addModelFile(
    root: string,
    workspaceId: string,
    model: NewModel,
): Promise<void> {
    await addComponentFile(root, workspaceId, newModelFile(model));
}

/** Makes one model under a name nobody has, last in its folder. */
export async function createModel(
    root: string,
    workspaceId: string,
    model: NewModel,
): Promise<void> {
    await createComponent(root, workspaceId, newModelFile(model));
}

/** Makes many models, all or none. */
export async function createModels(
    root: string,
    workspaceId: string,
    models: readonly NewModel[],
): Promise<void> {
    await createComponents(root, workspaceId, models.map(newModelFile));
}
